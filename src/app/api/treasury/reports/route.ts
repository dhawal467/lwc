import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  const [catRes, drawsRes, icRes] = await Promise.all([
    auth.supabase
      .from("fm_view_category_expenses")
      .select("*")
      .order("expense_month", { ascending: false })
      .order("total_amount", { ascending: false }),
    auth.supabase
      .from("fm_view_wallet_balances")
      .select("*")
      .eq("type", "personal_draw")
      .order("net_balance", { ascending: false }),
    auth.supabase
      .from("fm_view_intercompany_transfers")
      .select("*")
      .limit(50),
  ]);

  const reportErr = catRes.error || drawsRes.error || icRes.error;
  if (reportErr) {
    return NextResponse.json({ error: reportErr.message }, { status: 500 });
  }

  return NextResponse.json({
    categoryExpenses: catRes.data ?? [],
    personalDraws: drawsRes.data ?? [],
    interCompanyTransfers: icRes.data ?? [],
  });
}
