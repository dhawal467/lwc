import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { validateReconciliationPayload } from "@/lib/treasury/validators";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("fm_reconciliations")
    .select(
      "*, target:fm_nodes!fm_reconciliations_node_id_fkey(name, type)"
    )
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ reconciliations: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const parsed = validateReconciliationPayload(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const v = parsed.value;
    const { data: reconId, error } = await auth.supabase.rpc("fm_rpc_submit_reconciliation", {
      p_node_id: v.node_id,
      p_medium: v.medium,
      p_actual_balance: v.actual_balance,
      p_shortage_handling: v.shortage_handling,
      p_expense_category_id: v.expense_category_id ?? null,
      p_company: v.company,
      p_notes: v.notes ?? null,
      p_logged_by: auth.user.id,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, id: reconId }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Reconciliation submission failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
