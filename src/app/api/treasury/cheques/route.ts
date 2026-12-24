import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { isUuid } from "@/lib/treasury/validators";
import { getTodayIST } from "@/lib/date";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("fm_cheques")
    .select(
      "*, party:fm_nodes!fm_cheques_party_node_id_fkey(id, name, type), bank:fm_nodes!fm_cheques_company_bank_node_id_fkey(id, name, code)"
    )
    .order("cheque_date", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ cheques: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const amount = Number(body.amount);

    if (body.direction !== "incoming" && body.direction !== "outgoing") {
      return NextResponse.json({ error: "Invalid cheque direction" }, { status: 400 });
    }
    if (typeof body.cheque_number !== "string" || !body.cheque_number.trim()) {
      return NextResponse.json({ error: "Cheque number is required" }, { status: 400 });
    }
    if (typeof body.cheque_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.cheque_date)) {
      return NextResponse.json({ error: "Valid YYYY-MM-DD cheque date is required" }, { status: 400 });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Cheque amount must be greater than 0" }, { status: 400 });
    }
    if (!isUuid(body.company_bank_node_id) || !isUuid(body.party_node_id)) {
      return NextResponse.json({ error: "Valid bank and party IDs are required" }, { status: 400 });
    }

    const company =
      body.company === "laxmi_industries" ? "laxmi_industries" : "laxmi_wood_craft";

    const { data, error } = await auth.supabase
      .from("fm_cheques")
      .insert({
        direction: body.direction,
        cheque_number: body.cheque_number.trim(),
        cheque_date: body.cheque_date,
        issue_date:
          typeof body.issue_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.issue_date)
            ? body.issue_date
            : getTodayIST(),
        amount,
        company,
        company_bank_node_id: body.company_bank_node_id,
        party_node_id: body.party_node_id,
        status: "issued_received",
        logged_by: auth.user.id,
        notes: typeof body.notes === "string" ? body.notes.trim() || null : null,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ cheque: data }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to create PDC cheque";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
