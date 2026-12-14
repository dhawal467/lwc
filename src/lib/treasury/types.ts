export type TreasuryNodeType =
  | "person_wallet"
  | "office_safe"
  | "company_bank"
  | "client"
  | "vendor"
  | "karigar"
  | "expense_category"
  | "revenue_account"
  | "personal_draw"
  | "opening_equity";

export type TreasuryCompanyTag = "laxmi_industries" | "laxmi_wood_craft";

export type TreasuryPaymentMedium = "cash" | "bank_upi" | "cheque" | "non_monetary";

export type TreasuryBillingType = "pakka_billed" | "kaccha_cash";

export type TreasuryApprovalStatus = "auto_approved" | "pending" | "approved" | "rejected";

export type TreasuryChequeStatus =
  | "issued_received"
  | "deposited"
  | "cleared"
  | "bounced"
  | "extended"
  | "cancelled";

export type TreasuryUiAction =
  | "money_in"
  | "spot_expense"
  | "party_payment"
  | "bill_order"
  | "wallet_transfer"
  | "personal_draw"
  | "kasar_discount"
  | "inter_company"
  | "reconciliation_adj";

export interface TreasuryNode {
  id: string;
  code: string | null;
  name: string;
  type: TreasuryNodeType;
  owner_user_id: string | null;
  customer_id: string | null;
  worker_id: string | null;
  linked_draw_node_id: string | null;
  default_company: TreasuryCompanyTag;
  default_category_id: string | null;
  phone_number: string | null;
  is_system_node: boolean;
  is_active: boolean;
  last_used_at: string;
}

export interface WalletBalanceView {
  node_id: string;
  code: string | null;
  name: string;
  type: TreasuryNodeType;
  default_company: TreasuryCompanyTag;
  owner_user_id: string | null;
  cash_balance: number;
  bank_balance: number;
  net_balance: number;
}

export interface PartyBalanceView {
  node_id: string;
  name: string;
  type: "client" | "vendor" | "karigar";
  phone_number: string | null;
  default_company: TreasuryCompanyTag;
  default_category_id: string | null;
  customer_id: string | null;
  worker_id: string | null;
  total_debit: number;
  total_credit: number;
  net_outstanding: number;
  pakka_outstanding: number;
  floating_pdc_count: number;
  floating_pdc_amount: number;
  last_tx_date: string | null;
}

export interface PendingApprovalView {
  id: string;
  tx_group_id: string;
  entry_date: string;
  created_at: string;
  ui_action: TreasuryUiAction;
  amount: number;
  medium: TreasuryPaymentMedium;
  company: TreasuryCompanyTag;
  description: string | null;
  receipt_url: string | null;
  source_name: string;
  target_name: string;
  logged_by_name: string;
  on_behalf_of_name: string | null;
}

export interface TodayPulseRow {
  company: TreasuryCompanyTag;
  money_in_today: number;
  money_out_today: number;
}

export interface CategoryExpenseRow {
  category_id: string;
  category_code: string | null;
  category_name: string;
  company: TreasuryCompanyTag;
  expense_month: string;
  tx_count: number;
  total_amount: number;
  pakka_amount: number;
  kaccha_amount: number;
}

export interface InterCompanyTransferRow {
  id: string;
  entry_date: string;
  created_at: string;
  amount: number;
  medium: TreasuryPaymentMedium;
  description: string | null;
  from_bank_name: string;
  to_bank_name: string;
  logged_by_name: string;
}

export interface TreasuryCheque {
  id: string;
  direction: "incoming" | "outgoing";
  cheque_number: string;
  issue_date: string;
  cheque_date: string;
  amount: number;
  company: TreasuryCompanyTag;
  company_bank_node_id: string;
  party_node_id: string;
  party_name?: string;
  bank_name?: string;
  party?: { id: string; name: string; type: string } | { id: string; name: string; type: string }[] | null;
  bank?: { id: string; name: string; code: string | null } | { id: string; name: string; code: string | null }[] | null;
  status: TreasuryChequeStatus;
  cleared_ledger_entry_id: string | null;
  bounced_reason: string | null;
  notes: string | null;
  created_at: string;
}

export interface TreasuryEmi {
  id: string;
  title: string;
  amount: number;
  debit_day_of_month: number;
  company: TreasuryCompanyTag;
  company_bank_node_id: string;
  expense_category_node_id: string;
  remaining_installments: number | null;
  last_posted_month: string | null;
  is_active: boolean;
}

export const COMPANY_LABELS: Record<TreasuryCompanyTag, string> = {
  laxmi_wood_craft: "Laxmi Wood Craft",
  laxmi_industries: "Laxmi Industries",
};

export const BOSS_APPROVAL_THRESHOLD_INR = 500;
