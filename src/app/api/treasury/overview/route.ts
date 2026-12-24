import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { computeProjectedCashTimeline } from "@/lib/treasury/calculations";
import type {
  TreasuryChequeInput,
  TreasuryEmiInput,
} from "@/lib/treasury/calculations";
import type { TreasuryCompanyTag } from "@/lib/treasury/types";
import { getCurrentMonthIST } from "@/lib/date";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase, role } = auth;

  const [
    walletsRes,
    approvalsRes,
    pulseRes,
    chequesRes,
    emisRes,
    recentRes,
    categoriesRes,
  ] = await Promise.all([
    supabase
      .from("fm_view_wallet_balances")
      .select("*")
      .order("type", { ascending: true })
      .order("name", { ascending: true }),
    supabase.from("fm_view_pending_approvals").select("*"),
    supabase.from("fm_view_today_pulse").select("*"),
    supabase
      .from("fm_cheques")
      .select("*, fm_nodes!fm_cheques_party_node_id_fkey(name)")
      .in("status", ["issued_received", "deposited", "extended"])
      .order("cheque_date", { ascending: true }),
    supabase
      .from("fm_recurring_emis")
      .select("*")
      .eq("is_active", true),
    supabase
      .from("fm_ledger_entries")
      .select(
        "id, entry_date, ui_action, amount, medium, company, bill_type, description, status, is_voided, from_node:fm_nodes!fm_ledger_entries_from_node_id_fkey(name), to_node:fm_nodes!fm_ledger_entries_to_node_id_fkey(name)"
      )
      .eq("is_voided", false)
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("fm_nodes")
      .select("id, code, name")
      .eq("type", "expense_category")
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  const firstErr =
    walletsRes.error ||
    approvalsRes.error ||
    pulseRes.error ||
    chequesRes.error ||
    emisRes.error ||
    recentRes.error ||
    categoriesRes.error;

  if (firstErr) {
    return NextResponse.json({ error: firstErr.message }, { status: 500 });
  }

  const wallets = walletsRes.data ?? [];
  const currentMonthPrefix = getCurrentMonthIST();

  // Project short-term shortfall alerts across both company current banks
  const companyTags: TreasuryCompanyTag[] = ["laxmi_wood_craft", "laxmi_industries"];
  const mappedCheques: TreasuryChequeInput[] = (chequesRes.data ?? []).map((c) => {
    const party = Array.isArray(c.fm_nodes) ? c.fm_nodes[0] : c.fm_nodes;
    return {
      id: c.id,
      direction: c.direction,
      cheque_number: c.cheque_number,
      cheque_date: c.cheque_date,
      amount: Number(c.amount),
      company: c.company,
      party_name: party?.name ?? "Party",
      status: c.status,
    };
  });

  const mappedEmis: TreasuryEmiInput[] = (emisRes.data ?? []).map((e) => {
    const day = String(e.debit_day_of_month).padStart(2, "0");
    return {
      id: e.id,
      title: e.title,
      debit_date: `${currentMonthPrefix}-${day}`,
      amount: Number(e.amount),
      company: e.company,
      posted_this_month:
        typeof e.last_posted_month === "string" &&
        e.last_posted_month.startsWith(currentMonthPrefix),
    };
  });

  const bankTimelines = companyTags.map((comp) => {
    const bankCode = comp === "laxmi_industries" ? "BANK_LI" : "BANK_LWC";
    const bankWallet = wallets.find((w) => w.code === bankCode);
    const clearedBal = Number(bankWallet?.net_balance ?? 0);
    return {
      company: comp,
      ...computeProjectedCashTimeline(clearedBal, comp, mappedCheques, mappedEmis),
    };
  });

  const shortfallCount = bankTimelines.filter((t) => t.has_shortfall).length;
  const maxShortfallAmount = Math.max(
    0,
    ...bankTimelines.map((t) => t.max_shortfall_amount)
  );

  return NextResponse.json({
    isAdmin: role === "admin",
    wallets,
    categories: categoriesRes.data ?? [],
    pendingApprovals: approvalsRes.data ?? [],
    todayPulse: pulseRes.data ?? [],
    recentEntries: recentRes.data ?? [],
    alerts: {
      pendingApprovalCount: (approvalsRes.data ?? []).length,
      shortfallCount,
      maxShortfallAmount,
      bankTimelines,
    },
  });
}
