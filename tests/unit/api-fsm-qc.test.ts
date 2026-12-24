import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST as qcPost } from "@/app/api/qc/route";
import { GET as dashboardStatsGet } from "@/app/api/dashboard/stats/route";
import { GET as kanbanGet } from "@/app/api/kanban/route";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service";
import {
  advanceStage,
  advanceOrderItemStage,
  demoteOrderItemStage,
  sendBackOrderItemToStage,
  sendBackToStage,
} from "@/lib/fsm/engine";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceRoleClient: vi.fn(),
}));

vi.mock("@/lib/events", () => ({
  logOrderEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/fsm/engine", () => ({
  advanceStage: vi.fn().mockResolvedValue(undefined),
  advanceOrderItemStage: vi.fn().mockResolvedValue(undefined),
  demoteOrderItemStage: vi.fn().mockResolvedValue(undefined),
  sendBackOrderItemToStage: vi.fn().mockResolvedValue(undefined),
  sendBackToStage: vi.fn().mockResolvedValue(undefined),
}));

describe("Wave 1 — QC Fail Remediation, Kanban Dispatch & Dashboard Stats", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("BUG-01: POST /api/qc Phase 1 failure calls sendBackToStage so order never wedges in failed state", async () => {
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-1", app_metadata: { role: "manager" } } },
          error: null,
        }),
      },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({ data: { role: "manager" }, error: null }),
          })),
        })),
      })),
    });

    (createServiceRoleClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "order_stages") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: "stage-qc-1",
                    order_id: "ord-1",
                    order_item_id: null,
                    stage_key: "qc_check",
                    status: "in_progress",
                    sequence_position: 3,
                  },
                  error: null,
                }),
                is: vi.fn(() => ({
                  lt: vi.fn(() => ({
                    order: vi.fn(() => ({
                      limit: vi.fn(() => ({
                        maybeSingle: vi.fn().mockResolvedValue({
                          data: { stage_key: "polish" },
                          error: null,
                        }),
                      })),
                    })),
                  })),
                })),
              })),
            })),
          };
        }
        if (table === "orders") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: { status: "in_production", deleted_at: null },
                  error: null,
                }),
              })),
            })),
          };
        }
        if (table === "qc_checks") {
          return {
            insert: vi.fn().mockResolvedValue({ error: null }),
          };
        }
        return {};
      }),
    });

    const req = new Request("http://localhost/api/qc", {
      method: "POST",
      body: JSON.stringify({
        order_stage_id: "stage-qc-1",
        passed: false,
        checklist_json: { "Polish/paint even?": false },
        failure_notes: "Swirl marks near edge",
        photo_url: "https://cdn.example.com/qc/1.webp",
      }),
    });

    const res = await qcPost(req);
    expect(res.status).toBe(200);
    expect(sendBackToStage).toHaveBeenCalledWith("ord-1", "polish", "user-1");
    expect(advanceStage).not.toHaveBeenCalled();
    expect(advanceOrderItemStage).not.toHaveBeenCalled();
    expect(demoteOrderItemStage).not.toHaveBeenCalled();
    expect(sendBackOrderItemToStage).not.toHaveBeenCalled();
  });

  it("BUG-03: GET /api/kanban includes 'dispatched' status for Phase 2 order_items", async () => {
    const itemInCalls: unknown[] = [];

    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-1", app_metadata: { role: "manager" } } },
        }),
      },
      from: vi.fn((table: string) => {
        if (table === "orders") {
          return {
            select: vi.fn(() => ({
              not: vi.fn(() => ({
                in: vi.fn(() => ({
                  is: vi.fn().mockResolvedValue({ data: [], error: null }),
                })),
              })),
            })),
          };
        }
        if (table === "order_items") {
          return {
            select: vi.fn(() => ({
              in: vi.fn((col: string, vals: unknown[]) => {
                itemInCalls.push({ col, vals });
                return {
                  is: vi.fn().mockResolvedValue({ data: [], error: null }),
                };
              }),
            })),
          };
        }
        return {};
      }),
    });

    const res = await kanbanGet();
    expect(res.status).toBe(200);
    expect(itemInCalls).toEqual([
      { col: "status", vals: ["in_production", "on_hold", "dispatched"] },
    ]);
  });

  it("BUG-04: GET /api/dashboard/stats computes live onHoldOrders and balance_due receivables", async () => {
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-1", app_metadata: { role: "admin" } } },
        }),
      },
      from: vi.fn((table: string) => {
        if (table === "orders") {
          return {
            select: vi.fn((_cols: string, opts?: { count?: string; head?: boolean }) => {
              if (opts?.head) {
                return {
                  not: vi.fn(() => ({
                    is: vi.fn().mockResolvedValue({ count: 5, error: null }),
                  })),
                  lt: vi.fn(() => ({
                    not: vi.fn(() => ({
                      is: vi.fn().mockResolvedValue({ count: 2, error: null }),
                    })),
                  })),
                };
              }
              return {
                eq: vi.fn(() => ({
                  is: vi.fn().mockResolvedValue({
                    data: [{ id: "ord-hold-1" }],
                    error: null,
                  }),
                })),
              };
            }),
          };
        }
        if (table === "order_items") {
          return {
            select: vi.fn(() => ({
              or: vi.fn(() => ({
                is: vi.fn().mockResolvedValue({
                  data: [{ order_id: "ord-hold-1" }, { order_id: "ord-hold-2" }],
                  error: null,
                }),
              })),
            })),
          };
        }
        if (table === "order_financials") {
          return {
            select: vi.fn(() => ({
              neq: vi.fn(() => ({
                is: vi.fn().mockResolvedValue({
                  data: [
                    { balance_due: 25000 },
                    { balance_due: -1000 },
                    { balance_due: 15000 },
                  ],
                  error: null,
                }),
              })),
            })),
          };
        }
        return {};
      }),
    });

    const res = await dashboardStatsGet();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.activeOrders).toBe(5);
    expect(json.overdueOrders).toBe(2);
    expect(json.onHoldOrders).toBe(2);
    expect(json.totalOutstanding).toBe(40000);
  });

  it("BUG-01 / Phase 2: POST /api/qc handles passed, remediation_stage sendBack, demote fallback, and rejects non-qc stage", async () => {
    const authClient = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-1", app_metadata: { role: "manager" } } },
        }),
      },
    };
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(authClient);

    const makeStageServiceClient = (stageKey: string) => ({
      from: vi.fn((table: string) => {
        if (table === "order_stages") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: "st-1",
                    order_id: "ord-1",
                    order_item_id: "item-1",
                    stage_key: stageKey,
                    status: "in_progress",
                    sequence_position: 3,
                  },
                  error: null,
                }),
              })),
            })),
          };
        }
        if (table === "order_items") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: { id: "item-1", blocked: false, status: "in_production" },
                  error: null,
                }),
              })),
            })),
          };
        }
        if (table === "qc_checks") {
          return { insert: vi.fn().mockResolvedValue({ error: null }) };
        }
        return {};
      }),
    });

    (createServiceRoleClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(
      makeStageServiceClient("carpentry")
    );
    const nonQcRes = await qcPost(
      new Request("http://localhost/api/qc", {
        method: "POST",
        body: JSON.stringify({ order_stage_id: "st-1", passed: true, photo_url: "https://cdn.example.com/1.webp" }),
      })
    );
    expect(nonQcRes.status).toBe(400);

    (createServiceRoleClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(
      makeStageServiceClient("qc_check")
    );
    const passRes = await qcPost(
      new Request("http://localhost/api/qc", {
        method: "POST",
        body: JSON.stringify({ order_stage_id: "st-1", passed: true, photo_url: "https://cdn.example.com/1.webp" }),
      })
    );
    expect(passRes.status).toBe(200);
    expect(advanceOrderItemStage).toHaveBeenCalledWith("item-1", "user-1");

    const sendBackRes = await qcPost(
      new Request("http://localhost/api/qc", {
        method: "POST",
        body: JSON.stringify({
          order_stage_id: "st-1",
          passed: false,
          remediation_stage: "carpentry",
          photo_url: "https://cdn.example.com/2.webp",
        }),
      })
    );
    expect(sendBackRes.status).toBe(200);
    expect(sendBackOrderItemToStage).toHaveBeenCalledWith("item-1", "carpentry", "user-1");

    const demoteRes = await qcPost(
      new Request("http://localhost/api/qc", {
        method: "POST",
        body: JSON.stringify({
          order_stage_id: "st-1",
          passed: false,
          photo_url: "https://cdn.example.com/3.webp",
        }),
      })
    );
    expect(demoteRes.status).toBe(200);
    expect(demoteOrderItemStage).toHaveBeenCalledWith("item-1", "user-1");
  });
});
