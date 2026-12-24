import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";
import { computeProjectedCashTimeline } from "@/lib/treasury/calculations";
import type {
  TreasuryChequeInput,
  TreasuryEmiInput,
} from "@/lib/treasury/calculations";
import type { TreasuryCompanyTag } from "@/lib/treasury/types";
import { getCurrentMonthIST } from "@/lib/date";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const [
    approvalsRes,
    bankWalletsRes,
    outgoingChequesRes,
    emisRes,
  ] = await Promise.all([
    supabase
      .from("fm_view_pending_approvals")
      .select("id", { count: "exact", head: true }),
    supabase
      .from("fm_view_wallet_balances")
      .select("code, net_balance")
      .in("code", ["BANK_LWC", "BANK_LI"]),
    supabase
      .from("fm_cheques")
      .select(
        "id, direction, cheque_number, cheque_date, amount, company, status, fm_nodes!fm_cheques_party_node_id_fkey(name)"
      )
      .eq("direction", "outgoing")
      .in("status", ["issued_received", "deposited", "extended"])
      .order("cheque_date", { ascending: true }),
    supabase
      .from("fm_recurring_emis")
      .select("id, title, debit_day_of_month, amount, company, last_posted_month")
      .eq("is_active", true),
  ]);

  const firstErr =
    approvalsRes.error ||
    bankWalletsRes.error ||
    outgoingChequesRes.error ||
    emisRes.error;

  if (firstErr) {
    return internalErrorResponse("Treasury Alerts Count GET", firstErr);
  }

  const currentMonthPrefix = getCurrentMonthIST();
  const bankWallets = bankWalletsRes.data ?? [];

  const mappedCheques: TreasuryChequeInput[] = (outgoingChequesRes.data ?? []).map((c) => {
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

  const companyTags: TreasuryCompanyTag[] = ["laxmi_wood_craft", "laxmi_industries"];
  const shortfallCount = companyTags.reduce((count, comp) => {
    const bankCode = comp === "laxmi_industries" ? "BANK_LI" : "BANK_LWC";
    const bankWallet = bankWallets.find((w) => w.code === bankCode);
    const clearedBal = Number(bankWallet?.net_balance ?? 0);
    const timeline = computeProjectedCashTimeline(clearedBal, comp, mappedCheques, mappedEmis);
    return count + (timeline.has_shortfall ? 1 : 0);
  }, 0);

  return NextResponse.json({
    pendingApprovalCount: approvalsRes.count ?? 0,
    shortfallCount,
  });
}
