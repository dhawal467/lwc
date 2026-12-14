/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { bridgeWorkerDisbursementToTreasury, voidTreasuryTxGroup } from "@/lib/treasury/bridge";
import { isUuid } from "@/lib/treasury/validators";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month"); // YYYY-MM

  let query = supabase
    .from("worker_advances")
    .select("*")
    .eq("worker_id", params.id);

  if (month) {
    const startDate = `${month}-01`;
    const [year, m] = month.split('-').map(Number);
    const endDate = new Date(year, m, 0).toISOString().split('T')[0];
    query = query.gte("date", startDate).lte("date", endDate);
  }

  const { data, error } = await query.order("date", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Role check
  const { data: profile } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin" && profile?.role !== "manager") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { date, amount, notes, wallet_node_id, medium, company } = await request.json();

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return NextResponse.json({ error: "Amount must be greater than 0" }, { status: 400 });
    }

    const effectiveDate = date || new Date().toISOString().split('T')[0];
    let treasuryTxGroupId: string | null = null;

    if (isUuid(wallet_node_id)) {
      const { data: workerRow } = await supabase
        .from("workers")
        .select("name")
        .eq("id", params.id)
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
      .insert([{
        worker_id: params.id,
        date: effectiveDate,
        amount: numAmount,
        notes,
        recorded_by: user.id,
        treasury_tx_group_id: treasuryTxGroupId,
      }])
      .select()
      .single();

    if (error) {
      await voidTreasuryTxGroup(supabase, treasuryTxGroupId).catch(() => {});
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
