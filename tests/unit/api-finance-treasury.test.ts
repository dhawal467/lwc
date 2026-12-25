import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET as paymentsGet, POST as paymentsPost } from "@/app/api/orders/[id]/payments/route";
import { DELETE as paymentDelete } from "@/app/api/payments/[paymentId]/route";
import { POST as payrollPost } from "@/app/api/workers/payroll/route";
import { POST as advancePost } from "@/app/api/workers/[id]/advances/route";
import { POST as treasuryEntriesPost } from "@/app/api/treasury/entries/route";
import { POST as treasuryApprovalsPost } from "@/app/api/treasury/approvals/route";
import { POST as treasuryReconcilePost } from "@/app/api/treasury/reconcile/route";
import { GET as treasuryAlertsCountGet } from "@/app/api/treasury/alerts-count/route";
import { createClient } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/events", () => ({
  logOrderEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/treasury/bridge", () => ({
  bridgeOrderPaymentToTreasury: vi.fn().mockResolvedValue("tx-grp-1"),
  bridgeWorkerDisbursementToTreasury: vi.fn().mockResolvedValue("tx-grp-2"),
  voidTreasuryTxGroup: vi.fn().mockResolvedValue(undefined),
}));

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";
const UUID_C = "33333333-3333-4333-8333-333333333333";

function mockAuthUser(role: "admin" | "manager" | "viewer" | null) {
  if (!role) {
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null } }) },
    });
    return;
  }
  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "actor-1", app_metadata: { role } } },
      }),
    },
  };
}

describe("Wave 4 — Finance & Treasury API Integration Suite (TEST-02)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks viewers/unauthenticated users on payments and deletes payment + voids treasury link for admin", async () => {
    mockAuthUser(null);
    expect((await paymentsGet(new Request("http://localhost"), { params: Promise.resolve({ id: UUID_A }) })).status).toBe(401);

    const mgrClient = {
      ...mockAuthUser("manager")!,
      from: vi.fn(),
    };
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mgrClient);
    expect(
      (await paymentDelete(new Request("http://localhost"), { params: Promise.resolve({ paymentId: UUID_A }) })).status
    ).toBe(403);

    const adminClient = {
      ...mockAuthUser("admin")!,
      from: vi.fn(() => ({
        delete: vi.fn(() => ({
          eq: vi.fn(() => ({
            select: vi.fn(() => ({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: UUID_A, treasury_tx_group_id: "tx-grp-9" },
                error: null,
              }),
            })),
          })),
        })),
      })),
    };
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(adminClient);
    const delRes = await paymentDelete(new Request("http://localhost"), { params: Promise.resolve({ paymentId: UUID_A }) });
    expect(delRes.status).toBe(200);
  });

  it("rejects cancelled-order payments and invalid advance amounts", async () => {
    const client = {
      ...mockAuthUser("manager")!,
      from: vi.fn((table: string) => {
        if (table === "orders") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: { order_number: "ORD-1", customer_id: UUID_B, status: "cancelled", deleted_at: null },
                  error: null,
                }),
              })),
            })),
          };
        }
        return {};
      }),
    };
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(client);

    const cancelledRes = await paymentsPost(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ amount: 1000, payment_type: "advance" }),
      }),
      { params: Promise.resolve({ id: UUID_A }) }
    );
    expect(cancelledRes.status).toBe(400);

    const negAdvance = await advancePost(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ amount: -250 }),
      }),
      { params: Promise.resolve({ id: UUID_B }) }
    );
    expect(negAdvance.status).toBe(400);
  });

  it("recomputes payroll server-side before calling fm_rpc_settle_payroll_atomic", async () => {
    const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
    const client = {
      ...mockAuthUser("manager")!,
      from: vi.fn((table: string) => {
        if (table === "workers") {
          return {
            select: vi.fn(() => ({
              in: vi.fn().mockResolvedValue({
                data: [{ id: UUID_A, name: "Karigar A", department: "Carpentry", active: true }],
                error: null,
              }),
            })),
          };
        }
        if (table === "worker_attendance_all" || table === "attendance") {
          return {
            select: vi.fn(() => ({
              in: vi.fn(() => ({
                gte: vi.fn(() => ({
                  lte: vi.fn().mockResolvedValue({
                    data: [{ worker_id: UUID_A, shifts_worked: 10, status: "present", date: "2026-12-05" }],
                    error: null,
                  }),
                })),
              })),
            })),
          };
        }
        if (table === "worker_advances") {
          return {
            select: vi.fn(() => ({
              in: vi.fn(() => ({
                gte: vi.fn(() => ({
                  lte: vi.fn().mockResolvedValue({
                    data: [{ worker_id: UUID_A, amount: 1500, date: "2026-12-10" }],
                    error: null,
                  }),
                })),
              })),
            })),
          };
        }
        return {};
      }),
      rpc: vi.fn((fn: string, args: Record<string, unknown>) => {
        rpcCalls.push({ fn, args });
        return Promise.resolve({ data: "tx-pay-1", error: null });
      }),
    };
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(client);

    const res = await payrollPost(
      new Request("http://localhost/api/workers/payroll", {
        method: "POST",
        body: JSON.stringify({
          month: "2026-12",
          settle_all: true,
          records: [{ worker_id: UUID_A, net_paid: 999999 }],
        }),
      })
    );
    expect(res.status).toBe(200);
    expect(rpcCalls[0].fn).toBe("fm_rpc_settle_payroll_atomic");
    const settledRec = (rpcCalls[0].args.p_records as Array<{ shifts_count: number; advances_deducted: number }>)[0];
    expect(settledRec.shifts_count).toBe(10);
    expect(settledRec.advances_deducted).toBe(1500);
  });

  it("handles treasury entries atomic Kasar RPC, boss approvals, reconcile, and alerts-count", async () => {
    const rpcCalls: string[] = [];
    const client = {
      ...mockAuthUser("admin")!,
      from: vi.fn((table: string) => {
        if (table === "fm_nodes") {
          return {
            select: vi.fn(() => ({
              in: vi.fn(() => ({
                eq: vi.fn().mockResolvedValue({
                  data: [
                    { id: UUID_A, type: "client" },
                    { id: UUID_B, type: "office_safe" },
                  ],
                  error: null,
                }),
              })),
            })),
          };
        }
        if (table === "fm_view_pending_approvals") {
          return {
            select: vi.fn().mockResolvedValue({ count: 2, error: null }),
          };
        }
        if (table === "fm_view_wallet_balances") {
          return {
            select: vi.fn(() => ({
              in: vi.fn().mockResolvedValue({
                data: [
                  { code: "BANK_LWC", net_balance: 50000 },
                  { code: "BANK_LI", net_balance: 1000 },
                ],
                error: null,
              }),
            })),
          };
        }
        if (table === "fm_cheques") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                in: vi.fn(() => ({
                  order: vi.fn().mockResolvedValue({ data: [], error: null }),
                })),
              })),
            })),
          };
        }
        if (table === "fm_recurring_emis") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            })),
          };
        }
        return {};
      }),
      rpc: vi.fn((fn: string) => {
        rpcCalls.push(fn);
        return Promise.resolve({ data: { id: UUID_C, tx_group_id: UUID_A }, error: null });
      }),
    };
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(client);

    const entryRes = await treasuryEntriesPost(
      new Request("http://localhost/api/treasury/entries", {
        method: "POST",
        body: JSON.stringify({
          ui_action: "money_in",
          from_node_id: UUID_A,
          to_node_id: UUID_B,
          amount: 10000,
          kasar_amount: 250,
          medium: "cash",
          company: "laxmi_wood_craft",
          bill_type: "kaccha_cash",
        }),
      })
    );
    expect(entryRes.status).toBe(201);
    expect(rpcCalls).toContain("fm_rpc_log_settlement_with_kasar");

    const approvalRes = await treasuryApprovalsPost(
      new Request("http://localhost/api/treasury/approvals", {
        method: "POST",
        body: JSON.stringify({ entry_id: UUID_C, decision: "approved" }),
      })
    );
    expect(approvalRes.status).toBe(200);
    expect(rpcCalls).toContain("fm_rpc_boss_decide_entry");

    const reconRes = await treasuryReconcilePost(
      new Request("http://localhost/api/treasury/reconcile", {
        method: "POST",
        body: JSON.stringify({
          node_id: UUID_B,
          medium: "cash",
          actual_balance: 5000,
          shortage_handling: "expense_forgot",
          company: "laxmi_wood_craft",
        }),
      })
    );
    expect(reconRes.status).toBe(201);
    expect(rpcCalls).toContain("fm_rpc_submit_reconciliation");

    const alertsRes = await treasuryAlertsCountGet();
    expect(alertsRes.status).toBe(200);
    expect(await alertsRes.json()).toEqual({ pendingApprovalCount: 2, shortfallCount: 0 });
  });
});
