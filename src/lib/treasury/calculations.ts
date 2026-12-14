import {
  BOSS_APPROVAL_THRESHOLD_INR,
  type TreasuryApprovalStatus,
  type TreasuryBillingType,
  type TreasuryChequeStatus,
  type TreasuryCompanyTag,
  type TreasuryPaymentMedium,
  type TreasuryUiAction,
} from "./types";

export interface TreasuryLedgerEntryInput {
  id: string;
  entry_date?: string;
  from_node_id: string;
  to_node_id: string;
  amount: number;
  medium: TreasuryPaymentMedium;
  bill_type: TreasuryBillingType;
  ui_action: TreasuryUiAction;
  status: TreasuryApprovalStatus;
  is_voided: boolean;
}

export interface TreasuryChequeInput {
  id: string;
  direction: "incoming" | "outgoing";
  cheque_number: string;
  cheque_date: string;
  amount: number;
  company: TreasuryCompanyTag;
  party_name: string;
  status: TreasuryChequeStatus;
}

export interface TreasuryEmiInput {
  id: string;
  title: string;
  debit_date: string;
  amount: number;
  company: TreasuryCompanyTag;
  posted_this_month: boolean;
}

export interface ProjectedTimelineItem {
  id: string;
  date: string;
  kind: "cheque" | "emi";
  title: string;
  amount: number;
  status: string;
  projected_before: number;
  projected_after: number;
  is_shortfall: boolean;
}

export interface ProjectedCashTimelineResult {
  starting_balance: number;
  items: ProjectedTimelineItem[];
  has_shortfall: boolean;
  max_shortfall_amount: number;
}

export function needsBossApproval(
  action: TreasuryUiAction | "client_kasar",
  amount: number
): boolean {
  if (action === "spot_expense" || action === "kasar_discount" || action === "client_kasar") {
    return Number(amount) > BOSS_APPROVAL_THRESHOLD_INR;
  }
  return false;
}

/**
 * Computes monetary cash, bank, and net balance for any internal wallet/safe/bank/draw node.
 * Strictly ignores voided and non_monetary accrual entries.
 */
export function computeWalletBalances(
  nodeId: string,
  entries: TreasuryLedgerEntryInput[]
): { cash_balance: number; bank_balance: number; net_balance: number } {
  let cash = 0;
  let bank = 0;

  for (const e of entries) {
    if (e.is_voided || e.medium === "non_monetary") continue;
    if (e.from_node_id !== nodeId && e.to_node_id !== nodeId) continue;

    const amt = Number(e.amount) || 0;
    const signed = e.to_node_id === nodeId ? amt : -amt;

    if (e.medium === "cash") {
      cash += signed;
    } else if (e.medium === "bank_upi" || e.medium === "cheque") {
      bank += signed;
    }
  }

  return {
    cash_balance: Math.round(cash * 100) / 100,
    bank_balance: Math.round(bank * 100) / 100,
    net_balance: Math.round((cash + bank) * 100) / 100,
  };
}

/**
 * Computes receivable/payable balance for an external party (client, vendor, karigar).
 * Excludes voided and rejected entries.
 */
export function computePartyBalance(
  nodeId: string,
  partyType: "client" | "vendor" | "karigar",
  entries: TreasuryLedgerEntryInput[]
): { total_debit: number; total_credit: number; net_outstanding: number; pakka_outstanding: number } {
  let debit = 0;
  let credit = 0;
  let rawPakka = 0;

  for (const e of entries) {
    if (e.is_voided || e.status === "rejected") continue;
    const amt = Number(e.amount) || 0;

    if (e.to_node_id === nodeId) {
      debit += amt;
      if (e.bill_type === "pakka_billed") rawPakka += amt;
    }
    if (e.from_node_id === nodeId) {
      credit += amt;
      if (e.bill_type === "pakka_billed") rawPakka -= amt;
    }
  }

  const net = partyType === "client" ? debit - credit : credit - debit;
  const pakka = partyType === "client" ? rawPakka : -rawPakka;

  return {
    total_debit: Math.round(debit * 100) / 100,
    total_credit: Math.round(credit * 100) / 100,
    net_outstanding: Math.round(net * 100) / 100,
    pakka_outstanding: Math.round(pakka * 100) / 100,
  };
}

/**
 * Projects chronological bank balance after upcoming outgoing PDCs and unposted EMIs.
 */
export function computeProjectedCashTimeline(
  clearedBankBalance: number,
  company: TreasuryCompanyTag,
  cheques: TreasuryChequeInput[],
  emis: TreasuryEmiInput[]
): ProjectedCashTimelineResult {
  const activeStatuses: TreasuryChequeStatus[] = ["issued_received", "deposited", "extended"];

  const obligations = [
    ...cheques
      .filter(
        (c) =>
          c.company === company &&
          c.direction === "outgoing" &&
          activeStatuses.includes(c.status)
      )
      .map((c) => ({
        id: c.id,
        date: c.cheque_date,
        kind: "cheque" as const,
        title: `Cheque #${c.cheque_number} - ${c.party_name}`,
        amount: Number(c.amount) || 0,
        status: c.status,
      })),
    ...emis
      .filter((e) => e.company === company && !e.posted_this_month)
      .map((e) => ({
        id: e.id,
        date: e.debit_date,
        kind: "emi" as const,
        title: `EMI - ${e.title}`,
        amount: Number(e.amount) || 0,
        status: "pending_emi",
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  let running = Number(clearedBankBalance) || 0;
  let maxShortfall = 0;

  const items: ProjectedTimelineItem[] = obligations.map((item) => {
    const before = running;
    running = Math.round((running - item.amount) * 100) / 100;
    const isShortfall = running < 0;
    if (isShortfall) {
      maxShortfall = Math.max(maxShortfall, Math.abs(running));
    }
    return {
      ...item,
      projected_before: before,
      projected_after: running,
      is_shortfall: isShortfall,
    };
  });

  return {
    starting_balance: clearedBankBalance,
    items,
    has_shortfall: maxShortfall > 0,
    max_shortfall_amount: maxShortfall,
  };
}

export function computeKhataRunningBalance<T extends TreasuryLedgerEntryInput>(
  partyType: "client" | "vendor" | "karigar",
  entries: T[],
  partyNodeId: string
): Array<T & { debit: number; credit: number; running_balance: number }> {
  let running = 0;

  return entries
    .filter((e) => !e.is_voided && e.status !== "rejected")
    .map((e) => {
      const amt = Number(e.amount) || 0;
      const debit = e.to_node_id === partyNodeId ? amt : 0;
      const credit = e.from_node_id === partyNodeId ? amt : 0;

      running += partyType === "client" ? debit - credit : credit - debit;

      return {
        ...e,
        debit,
        credit,
        running_balance: Math.round(running * 100) / 100,
      };
    });
}

export function sumDenominations(counts: {
  n500?: number;
  n200?: number;
  n100?: number;
  loose?: number;
}): number {
  const n500 = Math.max(0, Number(counts.n500) || 0);
  const n200 = Math.max(0, Number(counts.n200) || 0);
  const n100 = Math.max(0, Number(counts.n100) || 0);
  const loose = Math.max(0, Number(counts.loose) || 0);
  return Math.round((n500 * 500 + n200 * 200 + n100 * 100 + loose) * 100) / 100;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}
