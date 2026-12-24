import type {
  TreasuryBillingType,
  TreasuryCompanyTag,
  TreasuryNodeType,
  TreasuryPaymentMedium,
  TreasuryUiAction,
} from "./types";
import { isSafeStorageOrHttpsUrl } from "@/lib/security/uploads";

const WALLET_NODE_TYPES: TreasuryNodeType[] = [
  "person_wallet",
  "office_safe",
  "company_bank",
];

const LEDGER_TRANSITION_MATRIX: Partial<
  Record<
    TreasuryUiAction,
    { from: TreasuryNodeType[]; to: TreasuryNodeType[] }
  >
> = {
  money_in: {
    from: ["client"],
    to: WALLET_NODE_TYPES,
  },
  spot_expense: {
    from: WALLET_NODE_TYPES,
    to: ["expense_category", "vendor", "karigar"],
  },
  party_payment: {
    from: WALLET_NODE_TYPES,
    to: ["vendor", "karigar", "client"],
  },
  wallet_transfer: {
    from: WALLET_NODE_TYPES,
    to: WALLET_NODE_TYPES,
  },
  personal_draw: {
    from: WALLET_NODE_TYPES,
    to: ["personal_draw"],
  },
  inter_company: {
    from: ["company_bank"],
    to: ["company_bank"],
  },
};

export function isValidLedgerTransition(
  uiAction: TreasuryUiAction,
  fromType: TreasuryNodeType,
  toType: TreasuryNodeType
): boolean {
  const rule = LEDGER_TRANSITION_MATRIX[uiAction];
  if (!rule) return false;
  return rule.from.includes(fromType) && rule.to.includes(toType);
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_COMPANIES: TreasuryCompanyTag[] = ["laxmi_industries", "laxmi_wood_craft"];
const VALID_MEDIA: TreasuryPaymentMedium[] = ["cash", "bank_upi", "cheque", "non_monetary"];
const VALID_BILL_TYPES: TreasuryBillingType[] = ["pakka_billed", "kaccha_cash"];
const VALID_ACTIONS: TreasuryUiAction[] = [
  "money_in",
  "spot_expense",
  "party_payment",
  "bill_order",
  "wallet_transfer",
  "personal_draw",
  "kasar_discount",
  "inter_company",
  "reconciliation_adj",
];

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

export interface CreateEntryInput {
  ui_action: TreasuryUiAction;
  from_node_id: string;
  to_node_id: string;
  amount: number;
  medium: TreasuryPaymentMedium;
  company: TreasuryCompanyTag;
  bill_type: TreasuryBillingType;
  description?: string | null;
  receipt_url?: string | null;
  on_behalf_of_node_id?: string | null;
  entry_date?: string;
}

export function validateCreateEntryPayload(
  raw: Record<string, unknown>
): ValidationResult<CreateEntryInput> {
  const ui_action = raw.ui_action as TreasuryUiAction;
  const from_node_id = raw.from_node_id;
  const to_node_id = raw.to_node_id;
  const rawAmount = Number(raw.amount);
  const amount = Math.round(rawAmount * 100) / 100;
  const medium = raw.medium as TreasuryPaymentMedium;
  const company = raw.company as TreasuryCompanyTag;
  const bill_type = (raw.bill_type ?? "kaccha_cash") as TreasuryBillingType;

  if (!VALID_ACTIONS.includes(ui_action)) {
    return { ok: false, error: "Invalid transaction action type" };
  }
  if (!isUuid(from_node_id) || !isUuid(to_node_id)) {
    return { ok: false, error: "Valid source and destination account IDs are required" };
  }
  if (from_node_id === to_node_id) {
    return { ok: false, error: "Source and destination accounts cannot be identical" };
  }
  if (!Number.isFinite(rawAmount) || amount <= 0 || amount > 100_000_000) {
    return { ok: false, error: "Amount must be between ₹1 and ₹10,00,00,000" };
  }
  if (!VALID_MEDIA.includes(medium)) {
    return { ok: false, error: "Invalid payment medium" };
  }
  if (!VALID_COMPANIES.includes(company)) {
    return { ok: false, error: "Invalid company tag" };
  }
  if (!VALID_BILL_TYPES.includes(bill_type)) {
    return { ok: false, error: "Invalid billing type" };
  }

  let validatedReceiptUrl: string | null = null;
  if (typeof raw.receipt_url === "string" && raw.receipt_url.trim() !== "") {
    if (!isSafeStorageOrHttpsUrl(raw.receipt_url, true)) {
      return { ok: false, error: "Invalid receipt attachment reference" };
    }
    validatedReceiptUrl = raw.receipt_url.trim();
  }

  return {
    ok: true,
    value: {
      ui_action,
      from_node_id,
      to_node_id,
      amount: Math.round(amount * 100) / 100,
      medium,
      company,
      bill_type,
      description: typeof raw.description === "string" ? raw.description.trim() || null : null,
      receipt_url: validatedReceiptUrl,
      on_behalf_of_node_id: isUuid(raw.on_behalf_of_node_id) ? raw.on_behalf_of_node_id : null,
      entry_date: typeof raw.entry_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.entry_date)
        ? raw.entry_date
        : undefined,
    },
  };
}

export interface ReconciliationInput {
  node_id: string;
  medium: "cash" | "bank_upi";
  actual_balance: number;
  shortage_handling: "expense_forgot" | "personal_draw" | "bank_charges";
  expense_category_id?: string | null;
  company: TreasuryCompanyTag;
  notes?: string | null;
}

export function validateReconciliationPayload(
  raw: Record<string, unknown>
): ValidationResult<ReconciliationInput> {
  if (!isUuid(raw.node_id)) {
    return { ok: false, error: "Valid target wallet or bank ID is required" };
  }
  if (raw.medium !== "cash" && raw.medium !== "bank_upi") {
    return { ok: false, error: "Reconciliation medium must be cash or bank_upi" };
  }
  const actual = Number(raw.actual_balance);
  if (!Number.isFinite(actual)) {
    return { ok: false, error: "Actual counted balance must be a valid number" };
  }
  if (raw.medium === "cash" && actual < 0) {
    return { ok: false, error: "Physical cash count cannot be negative" };
  }
  const handling = raw.shortage_handling;
  if (handling !== "expense_forgot" && handling !== "personal_draw" && handling !== "bank_charges") {
    return { ok: false, error: "Invalid shortage handling option" };
  }
  const company = raw.company as TreasuryCompanyTag;
  if (!VALID_COMPANIES.includes(company)) {
    return { ok: false, error: "Invalid company tag" };
  }

  return {
    ok: true,
    value: {
      node_id: raw.node_id,
      medium: raw.medium,
      actual_balance: Math.round(actual * 100) / 100,
      shortage_handling: handling,
      expense_category_id: isUuid(raw.expense_category_id) ? raw.expense_category_id : null,
      company,
      notes: typeof raw.notes === "string" ? raw.notes.trim() || null : null,
    },
  };
}
