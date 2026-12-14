"use client";

import React, { useState } from "react";
import { usePayments, useDeletePayment } from "@/hooks/usePayments";
import { AddPaymentModal } from "./AddPaymentModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Receipt, History, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface PaymentLedgerPanelProps {
  orderId: string;
  isAdmin: boolean;
}

export function PaymentLedgerPanel({ orderId, isAdmin }: PaymentLedgerPanelProps) {
  const { data, isLoading, isError } = usePayments(orderId);
  const deletePayment = useDeletePayment(orderId);
  const [modalOpen, setModalOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="p-4 space-y-4 animate-pulse">
        <div className="h-20 bg-surface-raised rounded-2xl border border-border" />
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-10 bg-surface-raised rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 text-center text-danger flex flex-col items-center gap-2 border border-dashed border-danger/25 rounded-2xl bg-danger-soft/30">
        <AlertCircle className="w-7 h-7" />
        <span className="text-sm font-medium">Failed to load payment history.</span>
      </div>
    );
  }

  const { payments = [], summary } = data || {};
  const { quoted_amount = 0, total_paid = 0, balance_due = 0 } = summary || {};

  const handleDelete = (id: string) => {
    if (window.confirm("Delete this payment record?")) {
      deletePayment.mutate(id);
    }
  };

  const getBalanceColor = () => {
    if (quoted_amount === null || quoted_amount === 0) return "text-text-muted";
    if (balance_due > 0) return "text-warning";
    if (balance_due === 0) return "text-success";
    return "text-text-primary";
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount);

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  return (
    <div className="space-y-5">
      {/* 3-Metric Bento Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-surface-raised border border-border/80">
          <p className="text-[10px] font-mono uppercase tracking-wider text-text-muted font-semibold">
            Quoted
          </p>
          <p className="text-base sm:text-lg font-mono font-bold text-text-primary mt-1 tabular-nums">
            {quoted_amount !== null && quoted_amount !== 0 ? formatCurrency(quoted_amount) : "—"}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-surface-raised border border-border/80">
          <p className="text-[10px] font-mono uppercase tracking-wider text-text-muted font-semibold">
            Paid
          </p>
          <p className="text-base sm:text-lg font-mono font-bold text-primary mt-1 tabular-nums">
            {formatCurrency(total_paid)}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-surface-raised border border-border/80">
          <p className="text-[10px] font-mono uppercase tracking-wider text-text-muted font-semibold">
            Balance
          </p>
          <p className={cn("text-base sm:text-lg font-mono font-bold mt-1 tabular-nums", getBalanceColor())}>
            {formatCurrency(balance_due)}
          </p>
        </div>
      </div>

      {/* Transaction Ledger */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-mono font-semibold text-text-secondary uppercase tracking-wider">
            <History className="w-3.5 h-3.5 text-primary" />
            <span>Transaction Log</span>
          </div>
          <Badge variant="secondary">{payments.length} entries</Badge>
        </div>

        {payments.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-border rounded-2xl bg-surface-raised/40">
            <Receipt className="w-6 h-6 text-text-muted mx-auto mb-2 opacity-60" />
            <p className="text-sm text-text-secondary font-medium">No payments logged yet.</p>
            <p className="text-xs text-text-muted mt-0.5">
              Record advances or final receipts below.
            </p>
          </div>
        ) : (
          <div className="border border-border/90 rounded-2xl overflow-hidden bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-surface-raised text-[10px] font-mono uppercase tracking-wider text-text-muted font-semibold border-b border-border/80">
                  <tr>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    <th className="px-4 py-2.5">Notes</th>
                    {isAdmin && <th className="px-4 py-2.5 text-right"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {payments.map((payment) => (
                    <tr key={payment.id} className="hover:bg-surface-raised/60 transition-colors group">
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-text-secondary">
                        {formatDate(payment.payment_date)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] px-2 py-0 border",
                            payment.payment_type === "advance" &&
                              "bg-success-soft text-success border-success/25",
                            payment.payment_type === "partial" &&
                              "bg-warning-soft text-warning border-warning/25",
                            payment.payment_type === "final" &&
                              "bg-primary-soft text-primary border-primary/25"
                          )}
                        >
                          {payment.payment_type}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-text-primary tabular-nums">
                        {formatCurrency(payment.amount)}
                      </td>
                      <td className="px-4 py-3 text-text-muted max-w-[160px] truncate text-xs">
                        {payment.notes || "—"}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => handleDelete(payment.id)}
                            className="p-1.5 text-text-muted hover:text-danger hover:bg-danger-soft rounded-lg transition-all sm:opacity-0 sm:group-hover:opacity-100"
                            title="Delete Payment"
                            aria-label="Delete payment"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-end pt-1">
        <Button onClick={() => setModalOpen(true)} className="gap-2">
          <Plus className="w-4 h-4" />
          <span>Record Payment</span>
        </Button>
      </div>

      <AddPaymentModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        orderId={orderId}
        currentBalance={balance_due}
        quotedAmount={quoted_amount}
      />
    </div>
  );
}
