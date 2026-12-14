import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { isUuid } from "@/lib/treasury/validators";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("fm_recurring_emis")
    .select(
      "*, bank:fm_nodes!fm_recurring_emis_company_bank_node_id_fkey(id, name, code), category:fm_nodes!fm_recurring_emis_expense_category_node_id_fkey(id, name)"
    )
    .eq("is_active", true)
    .order("debit_day_of_month", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ emis: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireTreasuryAuth(true);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const amount = Number(body.amount);
    const debitDay = Number(body.debit_day_of_month);

    if (typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json({ error: "EMI title is required" }, { status: 400 });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "EMI amount must be positive" }, { status: 400 });
    }
    if (!Number.isInteger(debitDay) || debitDay < 1 || debitDay > 31) {
      return NextResponse.json({ error: "Debit day must be between 1 and 31" }, { status: 400 });
    }
    if (!isUuid(body.company_bank_node_id) || !isUuid(body.expense_category_node_id)) {
      return NextResponse.json({ error: "Valid bank and category IDs required" }, { status: 400 });
    }

    const company =
      body.company === "laxmi_industries" ? "laxmi_industries" : "laxmi_wood_craft";

    const { data, error } = await auth.supabase
      .from("fm_recurring_emis")
      .insert({
        title: body.title.trim(),
        amount,
        debit_day_of_month: debitDay,
        company,
        company_bank_node_id: body.company_bank_node_id,
        expense_category_node_id: body.expense_category_node_id,
        remaining_installments:
          body.remaining_installments && Number(body.remaining_installments) > 0
            ? Number(body.remaining_installments)
            : null,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ emi: data }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to create EMI";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
