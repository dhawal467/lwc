import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { csvCell } from "@/lib/security/csv";
import { buildSecurityHeaders } from "@/lib/security/headers";
import { pickCreateOrderFields } from "@/lib/security/orders";
import { isSafeStorageOrHttpsUrl, validateImageFile } from "@/lib/security/uploads";
import { isValidLedgerTransition } from "@/lib/treasury/validators";
import {
  advanceOrderItemStage,
  confirmOrderItem,
  sendBackToStage,
} from "@/lib/fsm/engine";
import { createServiceRoleClient } from "@/lib/supabase/service";
import { createClient } from "@/lib/supabase/server";
import { POST as orderAdvancePost } from "@/app/api/orders/[id]/advance/route";
import { POST as orderSendbackPost } from "@/app/api/orders/[id]/sendback/route";
import { POST as itemAdvancePost } from "@/app/api/order-items/[itemId]/advance/route";
import { PATCH as orderPatch } from "@/app/api/orders/[id]/route";
import { POST as workersPost } from "@/app/api/workers/route";
import { PATCH as workerPatch } from "@/app/api/workers/[id]/route";
import { GET as financeOutstandingGet } from "@/app/api/finance/outstanding/route";
import { POST as orderItemsPost } from "@/app/api/orders/[id]/items/route";
import { POST as orderHoldPost } from "@/app/api/orders/[id]/hold/route";
import { PATCH as orderPriorityPatch } from "@/app/api/orders/[id]/priority/route";
import { internalErrorResponse } from "@/lib/auth/api-auth";

vi.mock("@/lib/supabase/service", () => ({
  createServiceRoleClient: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/events", () => ({
  logOrderEvent: vi.fn().mockResolvedValue(undefined),
}));

describe("Security Hardening Regression Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("CSV Formula Injection & Quote Escaping", () => {
    it("prefixes spreadsheet formula triggers and escapes double quotes", () => {
      expect(csvCell('=HYPERLINK("http://evil.com","Click")')).toBe(
        `"'=HYPERLINK(""http://evil.com"",""Click"")"`
      );
      expect(csvCell("+1234")).toBe(`"'+1234"`);
      expect(csvCell("-cmd|' /C calc'!A0")).toBe(`"'-cmd|' /C calc'!A0"`);
      expect(csvCell("@SUM(1+1)")).toBe(`"'@SUM(1+1)"`);
      expect(csvCell("\t=1+1")).toBe(`"'\t=1+1"`);
      expect(csvCell('Sharma "Royal" Works')).toBe(`"Sharma ""Royal"" Works"`);
      expect(csvCell(1500)).toBe(`"1500"`);
      expect(csvCell(null)).toBe(`""`);
    });
  });

  describe("HTTP Security Headers", () => {
    it("emits anti-clickjacking, nosniff, CSP frame-ancestors, HSTS, and blocks unsafe-eval", () => {
      const headers = buildSecurityHeaders();
      const map = Object.fromEntries(headers.map((h) => [h.key, h.value]));

      expect(map["X-Frame-Options"]).toBe("DENY");
      expect(map["X-Content-Type-Options"]).toBe("nosniff");
      expect(map["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
      expect(map["Strict-Transport-Security"]).toContain("max-age=31536000");
      expect(map["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
      expect(map["Content-Security-Policy"]).not.toContain("'unsafe-eval'");
    });
  });

  describe("Order Mass Assignment Allowlist", () => {
    it("strips privileged/internal fields, blocks manager priority, and validates quoted_amount", () => {
      const res = pickCreateOrderFields(
        {
          customer_id: "11111111-1111-1111-1111-111111111111",
          delivery_date: "2026-12-30",
          description: "Teak Dining Table",
          materials_checklist: ["Teak"],
          quoted_amount: 45000,
          track: "A",
          status: "completed",
          current_stage_key: "dispatch",
          priority: true,
          id: "deadbeef-dead-beef-dead-beefdeadbeef",
          deleted_at: "2026-01-01",
        },
        false
      );

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.value.status).toBe("confirmed");
        expect(res.value.priority).toBe(false);
        expect("current_stage_key" in res.value).toBe(false);
        expect("id" in res.value).toBe(false);
        expect("deleted_at" in res.value).toBe(false);
      }

      const adminRes = pickCreateOrderFields(
        {
          customer_id: "11111111-1111-1111-1111-111111111111",
          priority: true,
        },
        true
      );
      expect(adminRes.ok).toBe(true);
      if (adminRes.ok) {
        expect(adminRes.value.priority).toBe(true);
      }

      const negRes = pickCreateOrderFields(
        {
          customer_id: "11111111-1111-1111-1111-111111111111",
          quoted_amount: -500,
        },
        true
      );
      expect(negRes.ok).toBe(false);
    });
  });

  describe("Treasury Ledger Node-Type Transition Matrix", () => {
    it("blocks disallowed cross-node ledger pairs and permits valid double-entry routes", () => {
      expect(isValidLedgerTransition("party_payment", "office_safe", "expense_category")).toBe(false);
      expect(isValidLedgerTransition("money_in", "personal_draw", "office_safe")).toBe(false);
      expect(isValidLedgerTransition("inter_company", "person_wallet", "company_bank")).toBe(false);
      expect(isValidLedgerTransition("personal_draw", "person_wallet", "expense_category")).toBe(false);

      expect(isValidLedgerTransition("money_in", "client", "office_safe")).toBe(true);
      expect(isValidLedgerTransition("party_payment", "company_bank", "vendor")).toBe(true);
      expect(isValidLedgerTransition("personal_draw", "person_wallet", "personal_draw")).toBe(true);
      expect(isValidLedgerTransition("inter_company", "company_bank", "company_bank")).toBe(true);
    });
  });

  describe("Order FSM Guards", () => {
    it("blocks confirmOrderItem on non-confirmed items and rejects forward stage sendbacks", async () => {
      const mockFrom = vi.fn((table: string) => {
        if (table === "order_items") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: "item-1",
                    order_id: "ord-1",
                    status: "completed",
                    track: "A",
                    deleted_at: null,
                  },
                  error: null,
                }),
              })),
            })),
          };
        }
        if (table === "orders") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: "ord-1",
                    status: "in_production",
                    order_stages: [
                      { id: "st-1", stage_key: "carpentry", sequence_position: 10, status: "in_progress" },
                      { id: "st-4", stage_key: "dispatch", sequence_position: 40, status: "pending" },
                    ],
                  },
                  error: null,
                }),
              })),
            })),
          };
        }
        return {};
      });

      (createServiceRoleClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
        from: mockFrom,
      });

      await expect(confirmOrderItem("item-1", "actor-1")).rejects.toThrow(/confirmed/i);
      await expect(sendBackToStage("ord-1", "dispatch", "actor-1")).rejects.toThrow(/previous|earlier/i);
    });

    it("blocks advancing an on_hold order item", async () => {
      (createServiceRoleClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
        from: vi.fn(() => ({
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: "item-hold",
                  order_id: "ord-1",
                  status: "on_hold",
                  blocked: false,
                  order_stages: [
                    {
                      id: "st-2",
                      order_item_id: "item-hold",
                      stage_key: "polish",
                      sequence_position: 2,
                      status: "in_progress",
                    },
                  ],
                },
                error: null,
              }),
            })),
          })),
        })),
      });

      await expect(advanceOrderItemStage("item-hold", "actor-1")).rejects.toThrow(/in_production/i);
    });
  });

  describe("API Role & Priority Authorization Guards", () => {
    it("denies non-admin/non-manager users on service-role stage routes and manager priority escalation", async () => {
      const makeMockUserClient = (role: string) => ({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: "user-1", app_metadata: { role } } },
            error: null,
          }),
        },
        from: vi.fn(() => ({
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({ data: { role }, error: null }),
            })),
          })),
        })),
      });

      (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(makeMockUserClient("viewer"));

      const r1 = await orderAdvancePost(new Request("http://localhost"), { params: Promise.resolve({ id: "ord-1" }) });
      expect(r1.status).toBe(403);

      const r2 = await orderSendbackPost(
        new Request("http://localhost", {
          method: "POST",
          body: JSON.stringify({ targetStageKey: "carpentry" }),
        }),
        { params: Promise.resolve({ id: "ord-1" }) }
      );
      expect(r2.status).toBe(403);

      const r3 = await itemAdvancePost(new Request("http://localhost"), {
        params: Promise.resolve({ itemId: "item-1" }),
      });
      expect(r3.status).toBe(403);

      (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(makeMockUserClient("manager"));
      const r4 = await orderPatch(
        new Request("http://localhost", {
          method: "PATCH",
          body: JSON.stringify({ priority: true }),
        }),
        { params: Promise.resolve({ id: "ord-1" }) }
      );
      expect(r4.status).toBe(403);
    });
  });

  describe("SQL Migration 036 Security Hardening Contracts", () => {
    it("contains explicit fixes for legacy RLS escalation, signup role trigger, order_financials view, and storage policies", () => {
      const sql = fs.readFileSync(
        path.join(process.cwd(), "supabase/migrations/036_security_hardening.sql"),
        "utf8"
      );

      expect(sql).toContain('DROP POLICY IF EXISTS "Manager can update own user profile" ON public.users');
      expect(sql).toContain("SET (security_invoker = true)");
      expect(sql).toContain("REVOKE ALL ON public.order_financials FROM PUBLIC, anon");
      expect(sql).not.toContain("raw_user_meta_data->>'role'");
      expect(sql).toContain("approved_by IS NULL");
      expect(sql).toContain("approved_at IS NULL");
      expect(sql).toContain("fm_rpc_settle_payroll_atomic");
      expect(sql).toContain("FOR DELETE TO authenticated");
    });
  });

  describe("Upload MIME/Size & Safe URL Guards (SEC-03)", () => {
    it("enforces 5MB ceiling and allows only safe image MIME types", () => {
      expect(validateImageFile({ size: 1024, type: "image/webp" })).toEqual({ ok: true });
      expect(validateImageFile({ size: 2048, type: "image/heic" })).toEqual({ ok: true });
      expect(validateImageFile({ size: 6 * 1024 * 1024, type: "image/jpeg" }).ok).toBe(false);
      expect(validateImageFile({ size: 1024, type: "text/html" }).ok).toBe(false);
      expect(validateImageFile({ size: 0, type: "image/png" }).ok).toBe(false);
    });

    it("rejects javascript:/data:/protocol-relative URLs and accepts https and storage keys", () => {
      expect(isSafeStorageOrHttpsUrl("https://cdn.example.com/qc/photo.webp")).toBe(true);
      expect(isSafeStorageOrHttpsUrl("storage://treasury-receipts/2026/bill-1.webp")).toBe(true);
      expect(isSafeStorageOrHttpsUrl("2026/bill-1.webp")).toBe(true);
      expect(isSafeStorageOrHttpsUrl("javascript:alert(1)")).toBe(false);
      expect(isSafeStorageOrHttpsUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
      expect(isSafeStorageOrHttpsUrl("//evil.example/x.png")).toBe(false);
      expect(isSafeStorageOrHttpsUrl("../secret.png")).toBe(false);
    });
  });

  describe("Wave 2 Auth Uniformity, BUG-08 Role Fallback & Input Guards", () => {
    it("blocks managers from POST /api/workers and supports DB role fallback on workers/[id] & finance/outstanding", async () => {
      const makeProfileFallbackClient = (dbRole: string) => ({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: "user-1", app_metadata: {} } },
            error: null,
          }),
        },
        from: vi.fn((table: string) => {
          if (table === "users") {
            return {
              select: vi.fn(() => ({
                eq: vi.fn(() => ({
                  single: vi.fn().mockResolvedValue({ data: { role: dbRole }, error: null }),
                })),
              })),
            };
          }
          if (table === "workers") {
            return {
              update: vi.fn(() => ({
                eq: vi.fn(() => ({
                  select: vi.fn(() => ({
                    single: vi.fn().mockResolvedValue({
                      data: { id: "w-1", name: "Ramesh", active: false },
                      error: null,
                    }),
                  })),
                })),
              })),
            };
          }
          if (table === "order_financials") {
            return {
              select: vi.fn().mockResolvedValue({ data: [], error: null }),
            };
          }
          return {};
        }),
      });

      // Manager blocked on POST /api/workers
      (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(
        makeProfileFallbackClient("manager")
      );
      const rWorkerCreateMgr = await workersPost(
        new Request("http://localhost/api/workers", {
          method: "POST",
          body: JSON.stringify({ name: "Test Artisan", department: "Carpentry" }),
        })
      );
      expect(rWorkerCreateMgr.status).toBe(403);

      // Admin resolved strictly from public.users succeeds on PATCH /api/workers/[id] & GET /api/finance/outstanding
      (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(
        makeProfileFallbackClient("admin")
      );
      const rWorkerPatchAdmin = await workerPatch(
        new Request("http://localhost/api/workers/w-1", {
          method: "PATCH",
          body: JSON.stringify({ active: false }),
        }),
        { params: Promise.resolve({ id: "w-1" }) }
      );
      expect(rWorkerPatchAdmin.status).toBe(200);

      const rFinanceAdmin = await financeOutstandingGet(
        new Request("http://localhost/api/finance/outstanding")
      );
      expect(rFinanceAdmin.status).toBe(200);
    });

    it("rejects negative unit_price and unsafe photo_url in POST /api/orders/[id]/items", async () => {
      (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: "user-1", app_metadata: { role: "manager" } } },
          }),
        },
      });

      const badPrice = await orderItemsPost(
        new Request("http://localhost/api/orders/ord-1/items", {
          method: "POST",
          body: JSON.stringify({
            name: "Chair",
            track: "A",
            quantity: 1,
            unit_price: -100,
          }),
        }),
        { params: Promise.resolve({ id: "ord-1" }) }
      );
      expect(badPrice.status).toBe(400);

      const badPhoto = await orderItemsPost(
        new Request("http://localhost/api/orders/ord-1/items", {
          method: "POST",
          body: JSON.stringify({
            name: "Chair",
            track: "A",
            quantity: 1,
            photo_url: "javascript:alert(1)",
          }),
        }),
        { params: Promise.resolve({ id: "ord-1" }) }
      );
      expect(badPhoto.status).toBe(400);
    });

    it("verifies Migration 037 indexes, private receipt bucket, archive view, and financial triggers", () => {
      const sql = fs.readFileSync(
        path.join(process.cwd(), "supabase/migrations/037_platform_hardening_and_receipts.sql"),
        "utf8"
      );

      expect(sql).toContain("idx_orders_active_status_delivery");
      expect(sql).toContain("treasury-receipts");
      expect(sql).toContain("worker_attendance_all");
      expect(sql).toContain("process_audit_log()");
      expect(sql).toContain("fm_rpc_log_settlement_with_kasar");

      const sql038 = fs.readFileSync(
        path.join(process.cwd(), "supabase/migrations/038_khata_order_accrual_sync.sql"),
        "utf8"
      );
      expect(sql038).toContain("uq_fm_order_accrual_bill");
      expect(sql038).toContain("sync_order_accrual_to_fm_ledger");
      expect(sql038).toContain("SYS_SALES_REVENUE");
    });

    it("enforces deleted_at IS NULL on hold/priority endpoints and sanitizes 500 error responses", async () => {
      const deletedIsFilters: string[] = [];
      (createServiceRoleClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
        from: vi.fn(() => ({
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              is: vi.fn((col: string) => {
                deletedIsFilters.push(col);
                return { single: vi.fn().mockResolvedValue({ data: null, error: null }) };
              }),
            })),
          })),
          update: vi.fn(() => ({
            eq: vi.fn(() => ({
              is: vi.fn((col: string) => {
                deletedIsFilters.push(col);
                return {
                  select: vi.fn(() => ({
                    single: vi.fn().mockResolvedValue({ data: null, error: null }),
                  })),
                };
              }),
            })),
          })),
        })),
      });

      (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: "u-admin", app_metadata: { role: "admin" } } },
          }),
        },
      });

      const holdRes = await orderHoldPost(new Request("http://localhost", { method: "POST" }), {
        params: Promise.resolve({ id: "ord-deleted" }),
      });
      expect(holdRes.status).toBe(404);

      const prioRes = await orderPriorityPatch(
        new Request("http://localhost", {
          method: "PATCH",
          body: JSON.stringify({ priority: true }),
        }),
        { params: Promise.resolve({ id: "ord-deleted" }) }
      );
      expect(prioRes.status).toBe(404);
      expect(deletedIsFilters).toEqual(["deleted_at", "deleted_at"]);

      const safeErr = internalErrorResponse("TestContext", new Error("secret postgres schema detail"));
      expect(safeErr.status).toBe(500);
      expect(await safeErr.json()).toEqual({ error: "Internal Server Error" });
    });
  });
});
