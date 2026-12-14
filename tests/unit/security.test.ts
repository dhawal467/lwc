import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { csvCell } from "@/lib/security/csv";
import { buildSecurityHeaders } from "@/lib/security/headers";
import { pickCreateOrderFields } from "@/lib/security/orders";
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
    it("emits anti-clickjacking, nosniff, CSP frame-ancestors, and HSTS headers", () => {
      const headers = buildSecurityHeaders();
      const map = Object.fromEntries(headers.map((h) => [h.key, h.value]));

      expect(map["X-Frame-Options"]).toBe("DENY");
      expect(map["X-Content-Type-Options"]).toBe("nosniff");
      expect(map["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
      expect(map["Strict-Transport-Security"]).toContain("max-age=31536000");
      expect(map["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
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

      const r1 = await orderAdvancePost(new Request("http://localhost"), { params: { id: "ord-1" } });
      expect(r1.status).toBe(403);

      const r2 = await orderSendbackPost(
        new Request("http://localhost", {
          method: "POST",
          body: JSON.stringify({ targetStageKey: "carpentry" }),
        }),
        { params: { id: "ord-1" } }
      );
      expect(r2.status).toBe(403);

      const r3 = await itemAdvancePost(new Request("http://localhost"), {
        params: { itemId: "item-1" },
      });
      expect(r3.status).toBe(403);

      (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(makeMockUserClient("manager"));
      const r4 = await orderPatch(
        new Request("http://localhost", {
          method: "PATCH",
          body: JSON.stringify({ priority: true }),
        }),
        { params: { id: "ord-1" } }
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
});
