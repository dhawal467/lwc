import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import { GET as cronRetryGet } from "@/app/api/cron/notifications-retry/route";
import { GET as adminNotificationsGet, POST as adminNotificationsPost } from "@/app/api/admin/notifications/route";
import { GET as receiptUrlGet } from "@/app/api/treasury/receipt-url/route";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service";
import { sendTextMessage, sendPhotoMessage } from "@/lib/notifications/telegram";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceRoleClient: vi.fn(),
}));

vi.mock("@/lib/notifications/telegram", () => ({
  getConfig: vi.fn(() => ({ token: "bot-token", chatId: "-1001" })),
  sendTextMessage: vi.fn(),
  sendPhotoMessage: vi.fn(),
}));

describe("Wave 4 — Notification Retry Cron, Admin Console & Private Receipt URLs", () => {
  const originalSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "super-secret-cron-token-123";
  });

  afterAll(() => {
    process.env.CRON_SECRET = originalSecret;
  });

  it("rejects missing, empty, or wrong CRON_SECRET with 401", async () => {
    const noHeader = await cronRetryGet(new Request("http://localhost/api/cron/notifications-retry"));
    expect(noHeader.status).toBe(401);

    const wrongHeader = await cronRetryGet(
      new Request("http://localhost/api/cron/notifications-retry", {
        headers: { authorization: "Bearer wrong-token" },
      })
    );
    expect(wrongHeader.status).toBe(401);

    process.env.CRON_SECRET = "";
    const emptyEnv = await cronRetryGet(
      new Request("http://localhost/api/cron/notifications-retry", {
        headers: { authorization: "Bearer " },
      })
    );
    expect(emptyEnv.status).toBe(401);
  });

  it("claims pending rows once, marks sent on success, and marks dead_letter when max_retries reached", async () => {
    const queueUpdates: Array<{ values: Record<string, unknown>; id: string }> = [];
    const logInserts: Array<Record<string, unknown>> = [];

    const pendingRows = [
      {
        id: "q-success",
        event_id: "ev-1",
        order_id: "ord-1",
        order_item_id: null,
        event_type: "order_confirmed",
        payload: { order_number: "ORD-1", track: "A", first_stage: "carpentry" },
        photo_url: null,
        status: "pending",
        retry_count: 0,
        max_retries: 3,
      },
      {
        id: "q-exhausted",
        event_id: "ev-2",
        order_id: "ord-2",
        order_item_id: null,
        event_type: "order_hold",
        payload: { order_number: "ORD-2" },
        photo_url: null,
        status: "pending",
        retry_count: 2,
        max_retries: 3,
      },
      {
        id: "q-raced",
        event_id: "ev-3",
        order_id: "ord-3",
        order_item_id: null,
        event_type: "order_resume",
        payload: { order_number: "ORD-3" },
        photo_url: null,
        status: "pending",
        retry_count: 0,
        max_retries: 3,
      },
    ];

    (sendTextMessage as unknown as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({ ok: true, messageId: 9001 })
      .mockResolvedValueOnce({ ok: false, error: "429 Too Many Requests" });

    (createServiceRoleClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "notification_queue") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                lte: vi.fn(() => ({
                  order: vi.fn(() => ({
                    limit: vi.fn().mockResolvedValue({ data: pendingRows, error: null }),
                  })),
                })),
              })),
            })),
            update: vi.fn((values: Record<string, unknown>) => ({
              eq: vi.fn((_col: string, id: string) => {
                if (values.status === "processing") {
                  return {
                    eq: vi.fn(() => ({
                      select: vi.fn(() => ({
                        maybeSingle: vi.fn().mockResolvedValue({
                          data: id === "q-raced" ? null : pendingRows.find((r) => r.id === id),
                          error: null,
                        }),
                      })),
                    })),
                  };
                }
                queueUpdates.push({ values, id });
                return Promise.resolve({ error: null });
              }),
            })),
          };
        }
        if (table === "notification_log") {
          return {
            insert: vi.fn((row: Record<string, unknown>) => {
              logInserts.push(row);
              return Promise.resolve({ error: null });
            }),
          };
        }
        return {};
      }),
    });

    const res = await cronRetryGet(
      new Request("http://localhost/api/cron/notifications-retry", {
        headers: { authorization: "Bearer super-secret-cron-token-123" },
      })
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.processed).toBe(2);
    expect(json.sent).toBe(1);
    expect(json.deadLettered).toBe(1);
    expect(sendTextMessage).toHaveBeenCalledTimes(2);
    expect(sendPhotoMessage).not.toHaveBeenCalled();

    expect(queueUpdates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "q-success",
          values: expect.objectContaining({ status: "sent" }),
        }),
        expect.objectContaining({
          id: "q-exhausted",
          values: expect.objectContaining({ status: "dead_letter", retry_count: 3 }),
        }),
      ])
    );
    expect(logInserts.length).toBe(2);
  });

  it("blocks non-admin access on /api/admin/notifications and serves signed receipt URLs only for safe paths", async () => {
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "u-mgr", app_metadata: { role: "manager" } } },
        }),
      },
    });

    const adminDeniedGet = await adminNotificationsGet();
    expect(adminDeniedGet.status).toBe(403);

    const adminDeniedPost = await adminNotificationsPost(
      new Request("http://localhost/api/admin/notifications", {
        method: "POST",
        body: JSON.stringify({ queueId: "11111111-1111-1111-1111-111111111111" }),
      })
    );
    expect(adminDeniedPost.status).toBe(403);

    // Manager CAN request signed URL for valid private receipt path
    const createSignedUrl = vi.fn().mockResolvedValue({
      data: { signedUrl: "https://example.supabase.co/storage/v1/object/sign/treasury-receipts/2026/bill.webp?token=abc" },
      error: null,
    });
    (createServiceRoleClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      storage: { from: vi.fn(() => ({ createSignedUrl })) },
    });

    const badPath = await receiptUrlGet(
      new Request("http://localhost/api/treasury/receipt-url?path=javascript:alert(1)")
    );
    expect(badPath.status).toBe(400);

    const wrongBucket = await receiptUrlGet(
      new Request("http://localhost/api/treasury/receipt-url?path=storage://qc-photos/x.webp")
    );
    expect(wrongBucket.status).toBe(400);

    const goodPath = await receiptUrlGet(
      new Request("http://localhost/api/treasury/receipt-url?path=storage://treasury-receipts/2026/bill.webp")
    );
    expect(goodPath.status).toBe(200);
    const body = await goodPath.json();
    expect(body.url).toContain("token=abc");
    expect(createSignedUrl).toHaveBeenCalledWith("2026/bill.webp", 300);
  });
});
