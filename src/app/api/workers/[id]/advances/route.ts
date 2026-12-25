import { NextResponse } from "next/server";
import { bridgeWorkerDisbursementToTreasury, voidTreasuryTxGroup } from "@/lib/treasury/bridge";
import { isUuid } from "@/lib/treasury/validators";
import { getMonthRangeIST, getTodayIST } from "@/lib/date";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month"); // YYYY-MM

  let query = auth.supabase
    .from("worker_advances")
    .select("id, worker_id, date, amount, notes, recorded_by, treasury_tx_group_id, created_at")
    .eq("worker_id", id);

  if (month) {
    const { startDate, endDate } = getMonthRangeIST(month);
    query = query.gte("date", startDate).lte("date", endDate);
  }

  const { data, error } = await query.order("date", { ascending: false });
  if (error) return internalErrorResponse("Worker Advances GET", error);

  return NextResponse.json(data);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await params;

  try {
    const { date, amount, notes, wallet_node_id, medium, company } = await request.json();

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return NextResponse.json({ error: "Amount must be greater than 0" }, { status: 400 });
    }

    const effectiveDate = date || getTodayIST();
    let treasuryTxGroupId: string | null = null;

    if (isUuid(wallet_node_id)) {
      const { data: workerRow } = await supabase
        .from("workers")
        .select("name")
        .eq("id", id)
        .single();

      treasuryTxGroupId = await bridgeWorkerDisbursementToTreasury({
        supabase,
        userId: user.id,
        workerName: workerRow?.name || "Worker",
        kind: "advance",
        entryDate: effectiveDate,
        amount: numAmount,
        walletNodeId: wallet_node_id,
        medium: medium === "bank_upi" || medium === "cheque" ? medium : "cash",
        company: company === "laxmi_industries" ? "laxmi_industries" : "laxmi_wood_craft",
        notes: notes || null,
      });
    }

    const { data, error } = await supabase
      .from("worker_advances")
      .insert([
        {
          worker_id: id,
          date: effectiveDate,
          amount: numAmount,
          notes,
          recorded_by: user.id,
          treasury_tx_group_id: treasuryTxGroupId,
        },
      ])
      .select()
      .single();

    if (error) {
      await voidTreasuryTxGroup(supabase, treasuryTxGroupId, user.id).catch(() => {});
      return internalErrorResponse("Worker Advances POST", error);
    }

    return NextResponse.json(data, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to record advance";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
