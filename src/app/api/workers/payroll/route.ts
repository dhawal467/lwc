/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { calculatePayroll, getMonthDateRange } from "@/lib/payroll";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { isUuid } from "@/lib/treasury/validators";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get("month");
  const { month, startDate, endDate } = getMonthDateRange(monthParam);

  try {
    // 1. Fetch active workers
    const { data: workers, error: workersError } = await supabase
      .from("workers")
      .select("*")
      .or("active.eq.true,active.is.null")
      .order("name", { ascending: true });

    if (workersError) {
      return NextResponse.json({ error: workersError.message }, { status: 500 });
    }

    // 2. Fetch attendance for date range
    const { data: attendance, error: attendanceError } = await supabase
      .from("attendance")
      .select("worker_id, shifts_worked, status, date")
      .gte("date", startDate)
      .lte("date", endDate);

    if (attendanceError) {
      return NextResponse.json({ error: attendanceError.message }, { status: 500 });
    }

    // 3. Fetch advances for date range
    const { data: advances, error: advancesError } = await supabase
      .from("worker_advances")
      .select("worker_id, amount, date")
      .gte("date", startDate)
      .lte("date", endDate);

    if (advancesError) {
      return NextResponse.json({ error: advancesError.message }, { status: 500 });
    }

    // 4. Fetch frozen historical settlements if any
    const { data: settlements, error: settlementsError } = await supabase
      .from("payroll_settlements")
      .select("*")
      .eq("month", month);

    if (settlementsError) {
      console.warn("payroll_settlements query warning:", settlementsError.message);
    }

    // 5. Calculate Payroll
    const payrollResult = calculatePayroll(
      workers || [],
      attendance || [],
      advances || [],
      month,
      settlements || []
    );

    return NextResponse.json(payrollResult);
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to calculate payroll" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  try {
    const body = await request.json();
    const monthStr = typeof body.month === "string" ? body.month.trim() : "";
    if (!/^\d{4}-\d{2}$/.test(monthStr)) {
      return NextResponse.json(
        { error: "Valid YYYY-MM payroll month is required" },
        { status: 400 }
      );
    }

    const { startDate, endDate } = getMonthDateRange(monthStr);
    const requestedRecords =
      body.settle_all && Array.isArray(body.records)
        ? body.records
        : body.worker_id
        ? [{ worker_id: body.worker_id, notes: body.notes }]
        : [];

    if (requestedRecords.length === 0) {
      return NextResponse.json(
        { error: "worker_id or records array is required" },
        { status: 400 }
      );
    }

    const workerIds = requestedRecords
      .map((r: any) => r.worker_id)
      .filter((id: unknown): id is string => isUuid(id));

    if (workerIds.length === 0) {
      return NextResponse.json(
        { error: "Valid worker UUIDs are required" },
        { status: 400 }
      );
    }

    // Recompute authoritative wage & advance deductions server-side (zero client trust)
    const [workersRes, attendanceRes, advancesRes] = await Promise.all([
      supabase.from("workers").select("*").in("id", workerIds),
      supabase
        .from("attendance")
        .select("worker_id, shifts_worked, status, date")
        .in("worker_id", workerIds)
        .gte("date", startDate)
        .lte("date", endDate),
      supabase
        .from("worker_advances")
        .select("worker_id, amount, date")
        .in("worker_id", workerIds)
        .gte("date", startDate)
        .lte("date", endDate),
    ]);

    if (workersRes.error) {
      return NextResponse.json({ error: workersRes.error.message }, { status: 500 });
    }
    if (attendanceRes.error) {
      return NextResponse.json({ error: attendanceRes.error.message }, { status: 500 });
    }
    if (advancesRes.error) {
      return NextResponse.json({ error: advancesRes.error.message }, { status: 500 });
    }

    const serverPayroll = calculatePayroll(
      workersRes.data ?? [],
      attendanceRes.data ?? [],
      advancesRes.data ?? [],
      monthStr,
      []
    );

    const notesByWorker = new Map<string, string | null>(
      requestedRecords.map((r: any) => [
        String(r.worker_id),
        typeof r.notes === "string" ? r.notes.trim() || null : null,
      ])
    );

    const authoritativeRecords = serverPayroll.workers.map((w) => ({
      worker_id: w.id,
      shifts_count: w.shifts,
      daily_rate: w.dailyRate,
      gross_wage: w.gross,
      advances_deducted: w.advances,
      net_paid: w.netPayable,
      carryover_balance: w.carryover,
      notes: notesByWorker.get(w.id) ?? null,
    }));

    const walletNodeId = isUuid(body.wallet_node_id) ? body.wallet_node_id : null;
    const medium = body.medium === "bank_upi" || body.medium === "cheque" ? body.medium : "cash";
    const company = body.company === "laxmi_industries" ? "laxmi_industries" : "laxmi_wood_craft";
    const label =
      authoritativeRecords.length > 1
        ? `Monthly Payroll (${monthStr} · ${authoritativeRecords.length} artisans)`
        : `Monthly Payroll (${serverPayroll.workers[0]?.name || monthStr})`;

    const { data: txGroupId, error: rpcError } = await supabase.rpc(
      "fm_rpc_settle_payroll_atomic",
      {
        p_month: monthStr,
        p_records: authoritativeRecords,
        p_wallet_node_id: walletNodeId,
        p_medium: medium,
        p_company: company,
        p_notes: typeof body.notes === "string" ? body.notes.trim() || null : null,
        p_label: label,
      }
    );

    if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      count: authoritativeRecords.length,
      treasury_tx_group_id: txGroupId ?? null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to settle payroll" },
      { status: 500 }
    );
  }
}
