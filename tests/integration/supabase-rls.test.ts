import { describe, it, expect } from "vitest";
import { createClient } from "@supabase/supabase-js";

const runDbIntegration =
  process.env.RUN_DB_INTEGRATION === "1" &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

describe.runIf(runDbIntegration)("Supabase Migration & RLS Integration Suite (034-037)", () => {
  const getService = () =>
    createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

  it("exposes worker_attendance_all view and private treasury-receipts bucket", async () => {
    const supabase = getService();

    const { error: viewErr } = await supabase
      .from("worker_attendance_all")
      .select("id, worker_id, date, shifts_worked")
      .limit(1);
    expect(viewErr).toBeNull();

    const { data: buckets, error: bucketErr } = await supabase.storage.listBuckets();
    expect(bucketErr).toBeNull();
    const receiptBucket = buckets?.find((b) => b.id === "treasury-receipts");
    expect(receiptBucket).toBeDefined();
    expect(receiptBucket?.public).toBe(false);

    const { error: orderColErr } = await supabase
      .from("fm_ledger_entries")
      .select("id, order_id")
      .limit(1);
    expect(orderColErr).toBeNull();
  });

  it("rejects anon read on order_financials and worker_attendance_all", async () => {
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!anonKey) return;

    const anonClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, anonKey);
    const finRes = await anonClient.from("order_financials").select("order_id").limit(1);
    expect(finRes.error).not.toBeNull();
    expect(finRes.error?.message ?? "").not.toContain("fetch failed");

    const attRes = await anonClient.from("worker_attendance_all").select("id").limit(1);
    expect(attRes.error).not.toBeNull();
    expect(attRes.error?.message ?? "").not.toContain("fetch failed");
  });
});
