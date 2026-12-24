"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { fetchJson } from "@/lib/fetch-json";
import type {
  CategoryExpenseRow,
  InterCompanyTransferRow,
  PartyBalanceView,
  PendingApprovalView,
  TodayPulseRow,
  TreasuryBillingType,
  TreasuryCheque,
  TreasuryChequeStatus,
  TreasuryCompanyTag,
  TreasuryEmi,
  TreasuryPaymentMedium,
  TreasuryUiAction,
  WalletBalanceView,
} from "@/lib/treasury/types";
import type { ProjectedCashTimelineResult } from "@/lib/treasury/calculations";
import type { ReconciliationInput } from "@/lib/treasury/validators";

export interface TreasuryOverviewResponse {
  isAdmin: boolean;
  wallets: WalletBalanceView[];
  categories: Array<{ id: string; code: string | null; name: string }>;
  pendingApprovals: PendingApprovalView[];
  todayPulse: TodayPulseRow[];
  recentEntries: Array<{
    id: string;
    entry_date: string;
    ui_action: string;
    amount: number;
    medium: string;
    company: string;
    bill_type: string;
    description: string | null;
    status: string;
    from_node: { name: string } | { name: string }[] | null;
    to_node: { name: string } | { name: string }[] | null;
  }>;
  alerts: {
    pendingApprovalCount: number;
    shortfallCount: number;
    maxShortfallAmount: number;
    bankTimelines: Array<
      ProjectedCashTimelineResult & {
        company: "laxmi_wood_craft" | "laxmi_industries";
      }
    >;
  };
}

export interface LogTreasuryEntryPayload {
  action_kind?: "client_order" | "vendor_bill" | "karigar_work" | "client_kasar" | "vendor_kasar";
  party_node_id?: string;
  category_node_id?: string | null;
  ui_action?: TreasuryUiAction;
  from_node_id?: string;
  to_node_id?: string;
  vendor_node_id?: string | null;
  on_behalf_of_node_id?: string | null;
  amount: number;
  kasar_amount?: number;
  medium?: TreasuryPaymentMedium;
  company: TreasuryCompanyTag;
  bill_type?: TreasuryBillingType;
  description?: string | null;
  receipt_url?: string | null;
  entry_date?: string;
}

export interface CreateChequePayload {
  direction: "incoming" | "outgoing";
  cheque_number: string;
  cheque_date: string;
  amount: number;
  company: TreasuryCompanyTag;
  company_bank_node_id: string;
  party_node_id: string;
  notes?: string | null;
}

export interface CreateEmiPayload {
  title: string;
  amount: number;
  debit_day_of_month: number;
  company: TreasuryCompanyTag;
  company_bank_node_id: string;
  expense_category_node_id: string;
  remaining_installments?: number | null;
}

export interface SeedOpeningBalancePayload {
  wallet_seeds: Array<{
    node_code: string;
    cash_amount: number;
    bank_amount: number;
    company: TreasuryCompanyTag;
  }>;
  party_seeds: Array<{
    name: string;
    type: "client" | "vendor" | "karigar";
    phone?: string | null;
    company: TreasuryCompanyTag;
    pakka_amount: number;
    kaccha_amount: number;
  }>;
  pdc_seeds: Array<{
    direction: "incoming" | "outgoing";
    cheque_number: string;
    cheque_date: string;
    amount: number;
    company: TreasuryCompanyTag;
    bank_code: string;
    party_name: string;
    party_type: "client" | "vendor" | "karigar";
  }>;
}

export interface TreasuryAlertsCountResponse {
  pendingApprovalCount: number;
  shortfallCount: number;
}

export function useTreasuryAlertsCount() {
  return useQuery<TreasuryAlertsCountResponse>({
    queryKey: ["treasury", "alerts-count"],
    queryFn: () => fetchJson<TreasuryAlertsCountResponse>("/api/treasury/alerts-count"),
    staleTime: 60 * 1000,
  });
}

export function useTreasuryOverview() {
  return useQuery<TreasuryOverviewResponse>({
    queryKey: ["treasury", "overview"],
    queryFn: () => fetchJson<TreasuryOverviewResponse>("/api/treasury/overview"),
  });
}

export function useTreasuryParties() {
  return useQuery<{ parties: PartyBalanceView[] }>({
    queryKey: ["treasury", "parties"],
    queryFn: () => fetchJson<{ parties: PartyBalanceView[] }>("/api/treasury/parties"),
  });
}

export function useTreasuryPartyDetail(nodeId: string) {
  return useQuery<{
    party: PartyBalanceView;
    entries: Array<{
      id: string;
      entry_date: string;
      ui_action: string;
      bill_type: string;
      medium: string;
      description: string | null;
      status: string;
      debit: number;
      credit: number;
      running_balance: number;
    }>;
    cheques: TreasuryCheque[];
  }>({
    queryKey: ["treasury", "party", nodeId],
    queryFn: () => fetchJson(`/api/treasury/parties/${nodeId}`),
    enabled: !!nodeId,
  });
}

export function useTreasuryCheques() {
  return useQuery<{ cheques: TreasuryCheque[] }>({
    queryKey: ["treasury", "cheques"],
    queryFn: () => fetchJson<{ cheques: TreasuryCheque[] }>("/api/treasury/cheques"),
  });
}

export function useTreasuryEmis() {
  return useQuery<{ emis: TreasuryEmi[] }>({
    queryKey: ["treasury", "emis"],
    queryFn: () => fetchJson<{ emis: TreasuryEmi[] }>("/api/treasury/emis"),
  });
}

export function useTreasuryReconciliations() {
  return useQuery<{
    reconciliations: Array<{
      id: string;
      reconcile_date: string;
      medium: string;
      system_expected_balance: number;
      actual_counted_balance: number;
      difference: number;
      notes: string | null;
      target: { name: string; type: string } | null;
    }>;
  }>({
    queryKey: ["treasury", "reconcile"],
    queryFn: () => fetchJson("/api/treasury/reconcile"),
  });
}

export function useTreasuryReports() {
  return useQuery<{
    categoryExpenses: CategoryExpenseRow[];
    personalDraws: WalletBalanceView[];
    interCompanyTransfers: InterCompanyTransferRow[];
  }>({
    queryKey: ["treasury", "reports"],
    queryFn: () => fetchJson("/api/treasury/reports"),
  });
}

export function useLogTreasuryEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: LogTreasuryEntryPayload) =>
      fetchJson("/api/treasury/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["treasury"] });
      toast.success("Treasury entry recorded");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useDecideTreasuryApproval() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      entry_id: string;
      decision: "approved" | "rejected";
      rejection_reason?: string;
    }) =>
      fetchJson("/api/treasury/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["treasury"] });
      toast.success(
        vars.decision === "approved"
          ? "Expense approved"
          : "Rejected and moved to Personal Draw"
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useCreateTreasuryParty() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      name: string;
      type: "client" | "vendor" | "karigar";
      phone_number?: string;
      default_company: "laxmi_wood_craft" | "laxmi_industries";
    }) =>
      fetchJson("/api/treasury/parties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["treasury"] });
      toast.success("Party account added");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useCreateTreasuryCheque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateChequePayload) =>
      fetchJson("/api/treasury/cheques", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["treasury"] });
      toast.success("Cheque added to register");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useUpdateTreasuryChequeStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      status: TreasuryChequeStatus;
      new_date?: string;
      notes?: string;
    }) =>
      fetchJson(`/api/treasury/cheques/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["treasury"] });
      toast.success("Cheque status updated");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useCreateTreasuryEmi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateEmiPayload) =>
      fetchJson("/api/treasury/emis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["treasury"] });
      toast.success("Recurring EMI schedule added");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function usePostEmiDebit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (emiId: string) =>
      fetchJson(`/api/treasury/emis/${emiId}/post`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["treasury"] });
      toast.success("Monthly EMI debit posted");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useSubmitReconciliation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ReconciliationInput) =>
      fetchJson("/api/treasury/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["treasury"] });
      toast.success("Reconciliation saved to ledger");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useSeedOpeningBalance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: SeedOpeningBalancePayload) =>
      fetchJson("/api/treasury/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["treasury"] });
      toast.success("Opening balances seeded");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}
