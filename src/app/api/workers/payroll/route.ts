/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { calculatePayroll, getMonthDateRange } from "@/lib/payroll";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { bridgeWorkerDisbursementToTreasury, voidTreasuryTxGroup } from "@/lib/treasury/bridge";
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
  const { supabase, user } = auth;

  try {
    const body = await request.json();
    const nowIso = new Date().toISOString();

    if (body.settle_all && Array.isArray(body.records)) {
      const workerIds = body.records.map((r: any) => r.worker_id).filter(Boolean);
      const { data: existingSettlements } = await supabase
        .from("payroll_settlements")
        .select("treasury_tx_group_id")
        .eq("month", body.month)
        .in("worker_id", workerIds);

      const priorGroupIds = Array.from(
        new Set(
          (existingSettlements ?? [])
            .map((s) => s.treasury_tx_group_id)
            .filter((id): id is string => Boolean(id))
        )
      );

      const totalPayout = body.records.reduce(
        (sum: number, r: any) => sum + Math.max(0, Number(r.net_paid) || 0),
        0
      );

      let treasuryTxGroupId: string | null = null;
      if (isUuid(body.wallet_node_id) && totalPayout > 0) {
        treasuryTxGroupId = await bridgeWorkerDisbursementToTreasury({
          supabase,
          userId: user.id,
          workerName: `${body.month} · ${body.records.length} artisans`,
          kind: "payroll",
          entryDate: nowIso.split("T")[0],
          amount: totalPayout,
          walletNodeId: body.wallet_node_id,
          medium: body.medium === "bank_upi" || body.medium === "cheque" ? body.medium : "cash",
          company: body.company === "laxmi_industries" ? "laxmi_industries" : "laxmi_wood_craft",
          notes: body.notes || null,
        });
      }

      const recordsToUpsert = body.records.map((r: any) => ({
        worker_id: r.worker_id,
        month: body.month,
        shifts_count: r.shifts_count,
        daily_rate: r.daily_rate,
        gross_wage: r.gross_wage,
        advances_deducted: r.advances_deducted,
        net_paid: r.net_paid,
        carryover_balance: r.carryover_balance || 0,
        settled_by: user.id,
        settled_at: nowIso,
        notes: r.notes || null,
        treasury_tx_group_id: treasuryTxGroupId,
      }));

      const { data, error } = await supabase
        .from("payroll_settlements")
        .upsert(recordsToUpsert, { onConflict: "worker_id,month" })
        .select("id");

      if (error) {
        await voidTreasuryTxGroup(supabase, treasuryTxGroupId).catch(() => {});
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      await Promise.all(priorGroupIds.map((gid) => voidTreasuryTxGroup(supabase, gid).catch(() => {})));
      return NextResponse.json({ success: true, count: data?.length || recordsToUpsert.length });
    }

    if (!body.worker_id || !body.month) {
      return NextResponse.json(
        { error: "worker_id and month are required" },
        { status: 400 }
      );
    }

    const { data: priorSettlement } = await supabase
      .from("payroll_settlements")
      .select("treasury_tx_group_id")
      .eq("worker_id", body.worker_id)
      .eq("month", body.month)
      .maybeSingle();

    let singleTxGroupId: string | null = null;
    if (isUuid(body.wallet_node_id) && Number(body.net_paid) > 0) {
      const { data: workerRow } = await supabase
        .from("workers")
        .select("name")
        .eq("id", body.worker_id)
        .single();
      singleTxGroupId = await bridgeWorkerDisbursementToTreasury({
        supabase,
        userId: user.id,
        workerName: workerRow?.name || body.worker_id,
        kind: "payroll",
        entryDate: nowIso.split("T")[0],
        amount: Number(body.net_paid),
        walletNodeId: body.wallet_node_id,
        medium: body.medium === "bank_upi" || body.medium === "cheque" ? body.medium : "cash",
        company: body.company === "laxmi_industries" ? "laxmi_industries" : "laxmi_wood_craft",
        notes: body.notes || null,
      });
    }

    const recordToUpsert = {
      worker_id: body.worker_id,
      month: body.month,
      shifts_count: body.shifts_count,
      daily_rate: body.daily_rate,
      gross_wage: body.gross_wage,
      advances_deducted: body.advances_deducted,
      net_paid: body.net_paid,
      carryover_balance: body.carryover_balance || 0,
      settled_by: user.id,
      settled_at: nowIso,
      notes: body.notes || null,
      treasury_tx_group_id: singleTxGroupId,
    };

    const { data, error } = await supabase
      .from("payroll_settlements")
      .upsert([recordToUpsert], { onConflict: "worker_id,month" })
      .select("id")
      .single();

    if (error) {
      await voidTreasuryTxGroup(supabase, singleTxGroupId).catch(() => {});
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (priorSettlement?.treasury_tx_group_id) {
      await voidTreasuryTxGroup(supabase, priorSettlement.treasury_tx_group_id).catch(() => {});
    }

    return NextResponse.json({ success: true, settlement: data });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to settle payroll" },
      { status: 500 }
    );
  }
}
