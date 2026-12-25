import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { computeKhataRunningBalance } from "@/lib/treasury/calculations";
import { isUuid } from "@/lib/treasury/validators";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ nodeId: string }> }
) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { nodeId } = await params;

  if (!isUuid(nodeId)) {
    return NextResponse.json({ error: "Invalid party node ID" }, { status: 400 });
  }

  const [partyRes, entriesRes, chequesRes] = await Promise.all([
    auth.supabase
      .from("fm_view_party_balances")
      .select("*")
      .eq("node_id", nodeId)
      .single(),
    auth.supabase
      .from("fm_ledger_entries")
      .select(
        "id, entry_date, created_at, ui_action, from_node_id, to_node_id, amount, medium, company, bill_type, description, status, is_voided"
      )
      .or(`from_node_id.eq.${nodeId},to_node_id.eq.${nodeId}`)
      .eq("is_voided", false)
      .neq("status", "rejected")
      .order("entry_date", { ascending: true })
      .order("created_at", { ascending: true }),
    auth.supabase
      .from("fm_cheques")
      .select("*")
      .eq("party_node_id", nodeId)
      .order("cheque_date", { ascending: true }),
  ]);

  if (partyRes.error) {
    const isNotFound = partyRes.error.code === "PGRST116";
    return NextResponse.json(
      { error: isNotFound ? "Party not found" : partyRes.error.message },
      { status: isNotFound ? 404 : 500 }
    );
  }
  if (!partyRes.data) {
    return NextResponse.json({ error: "Party not found" }, { status: 404 });
  }
  if (entriesRes.error) {
    return NextResponse.json({ error: entriesRes.error.message }, { status: 500 });
  }
  if (chequesRes.error) {
    return NextResponse.json({ error: chequesRes.error.message }, { status: 500 });
  }

  const rows = computeKhataRunningBalance(
    partyRes.data.type,
    (entriesRes.data ?? []).map((e) => ({
      ...e,
      amount: Number(e.amount),
    })),
    nodeId
  );

  return NextResponse.json({
    party: partyRes.data,
    entries: rows,
    cheques: chequesRes.data ?? [],
  });
}
