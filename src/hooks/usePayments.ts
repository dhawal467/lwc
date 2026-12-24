import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PaymentLedgerEntry } from "../../types";
import { fetchJson } from "@/lib/fetch-json";

export interface PaymentSummary {
  quoted_amount: number;
  total_paid: number;
  balance_due: number;
}

export interface PaymentsResponse {
  payments: PaymentLedgerEntry[];
  summary: PaymentSummary;
}

export function usePayments(orderId: string) {
  return useQuery<PaymentsResponse>({
    queryKey: ["payments", orderId],
    queryFn: async () => {
      const res = await fetch(`/api/orders/${orderId}/payments`);
      if (!res.ok) throw new Error("Failed to fetch payments");
      return res.json();
    },
    enabled: !!orderId,
  });
}

export interface AddPaymentPayload extends Partial<PaymentLedgerEntry> {
  wallet_node_id?: string | null;
  medium?: "cash" | "bank_upi" | "cheque";
  company?: "laxmi_wood_craft" | "laxmi_industries";
  bill_type?: "kaccha_cash" | "pakka_billed";
}

export function useAddPayment(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: AddPaymentPayload) =>
      fetchJson(`/api/orders/${orderId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payments", orderId] });
      queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      queryClient.invalidateQueries({ queryKey: ["treasury"] });
    },
  });
}

export function useDeletePayment(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (paymentId: string) =>
      fetchJson(`/api/payments/${paymentId}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payments", orderId] });
      queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      queryClient.invalidateQueries({ queryKey: ["treasury"] });
    },
  });
}
