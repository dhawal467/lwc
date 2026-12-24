import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { isUuid } from "@/lib/treasury/validators";
import { getTodayIST } from "@/lib/date";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  try {
    const { amount, target_node_id } = await request.json();
    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || !isUuid(target_node_id)) {
      return NextResponse.json({ is_duplicate: false });
    }

    const today = getTodayIST();

    const { data, error } = await auth.supabase
      .from("fm_ledger_entries")
      .select(
        "id, amount, created_at, logged_by_user:users!fm_ledger_entries_logged_by_fkey(full_name, email)"
      )
      .eq("entry_date", today)
      .eq("amount", numericAmount)
      .eq("is_voided", false)
      .neq("status", "rejected")
      .or(`to_node_id.eq.${target_node_id},from_node_id.eq.${target_node_id}`)
      .limit(1);

    if (error || !data || data.length === 0) {
      return NextResponse.json({ is_duplicate: false });
    }

    const row = data[0];
    const logger = Array.isArray(row.logged_by_user)
      ? row.logged_by_user[0]
      : row.logged_by_user;

    return NextResponse.json({
      is_duplicate: true,
      existing_tx: {
        id: row.id,
        amount: row.amount,
        created_at: row.created_at,
        logged_by_name: logger?.full_name || logger?.email || "Team Member",
      },
    });
  } catch {
    return NextResponse.json({ is_duplicate: false });
  }
}
