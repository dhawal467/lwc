"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Plus, Percent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  useLogTreasuryEntry,
  useTreasuryOverview,
  useTreasuryPartyDetail,
} from "@/hooks/useTreasury";
import { formatINR } from "@/lib/treasury/calculations";
import type { TreasuryBillingType } from "@/lib/treasury/types";

export default function PartyKhataDetailPage() {
  const { nodeId } = useParams<{ nodeId: string }>();
  const { data, isLoading, isError, refetch } = useTreasuryPartyDetail(nodeId);
  const { data: overview } = useTreasuryOverview();
  const logEntry = useLogTreasuryEntry();

  const [billFilter, setBillFilter] = useState<"all" | TreasuryBillingType>("all");
  const [modalMode, setModalMode] = useState<"bill" | "kasar" | null>(null);
  const [modalAmount, setModalAmount] = useState("");
  const [modalDesc, setModalDesc] = useState("");
  const [modalBillType, setModalBillType] = useState<TreasuryBillingType>("kaccha_cash");
  const [modalCategoryId, setModalCategoryId] = useState("");

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="h-16 rounded-2xl bg-surface border border-border animate-pulse" />
        <div className="h-64 rounded-2xl bg-surface border border-border animate-pulse" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card className="max-w-lg mx-auto mt-10">
        <CardContent className="p-8 text-center space-y-4">
          <p className="text-sm text-danger">Unable to load party ledger.</p>
          <div className="flex justify-center gap-2">
            <Button variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
            <Link href="/dashboard/treasury/khata">
              <Button variant="ghost">Back to Khata</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const { party, entries, cheques } = data;
  const visibleEntries = entries.filter(
    (e) => billFilter === "all" || e.bill_type === billFilter
  );
  const categories = overview?.categories ?? [];

  const handleSubmitModal = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(modalAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    const actionKind =
      modalMode === "bill"
        ? party.type === "karigar"
          ? "karigar_work"
          : party.type === "vendor"
          ? "vendor_bill"
          : "client_order"
        : party.type === "client"
        ? "client_kasar"
        : "vendor_kasar";

    logEntry.mutate(
      {
        action_kind: actionKind,
        party_node_id: party.node_id,
        category_node_id: modalCategoryId || null,
        amount: amt,
        company: party.default_company,
        bill_type: modalBillType,
        description: modalDesc.trim() || null,
      },
      {
        onSuccess: () => {
          setModalMode(null);
          setModalAmount("");
          setModalDesc("");
        },
      }
    );
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20 lg:pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/dashboard/treasury/khata">
            <Button variant="secondary" size="icon" aria-label="Back to Khata Directory">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div className="min-w-0">
            <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary truncate leading-tight">
              {party.name}
            </h1>
            <p className="text-xs text-text-muted capitalize">
              {party.type} ledger {party.phone_number ? `· ${party.phone_number}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setModalMode("kasar")}
            className="gap-1.5"
          >
            <Percent className="w-3.5 h-3.5" />
            <span>Log Kasar</span>
          </Button>
          <Button size="sm" onClick={() => setModalMode("bill")} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            <span>
              {party.type === "karigar"
                ? "Log Work Done"
                : party.type === "vendor"
                ? "Log Purchase Bill"
                : "Log Order Accrual"}
            </span>
          </Button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="rounded-2xl border border-border/80 bg-surface/80 backdrop-blur-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border/80">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-text-secondary">Net Balance</p>
          <p className="text-2xl font-mono font-semibold text-text-primary tabular-nums">
            {formatINR(Math.abs(party.net_outstanding))}
          </p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-text-secondary">Pakka Billed Net</p>
          <p className="text-2xl font-mono font-semibold text-text-primary tabular-nums">
            {formatINR(Math.abs(party.pakka_outstanding))}
          </p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-text-secondary">Floating PDC Cheques</p>
          <p className="text-2xl font-mono font-semibold text-text-primary tabular-nums">
            {party.floating_pdc_count} ({formatINR(party.floating_pdc_amount)})
          </p>
        </div>
      </div>

      {/* Filter & Running Ledger Table */}
      <Card>
        <CardHeader className="border-b border-border/80 pb-4 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-lg">Running Account Statement</CardTitle>
          <select
            value={billFilter}
            onChange={(e) => setBillFilter(e.target.value as typeof billFilter)}
            className="h-9 rounded-lg border border-border bg-surface-raised px-3 text-xs font-medium"
          >
            <option value="all">All Entries</option>
            <option value="pakka_billed">Pakka Only</option>
            <option value="kaccha_cash">Kaccha Only</option>
          </select>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {visibleEntries.length === 0 ? (
            <div className="p-10 text-center text-sm text-text-muted">
              No ledger movements recorded yet.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/80 text-xs text-text-muted text-left">
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Particulars</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium text-right">Debit</th>
                  <th className="py-3 px-4 font-medium text-right">Credit</th>
                  <th className="py-3 px-4 font-medium text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {visibleEntries.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-raised/40">
                    <td className="py-3 px-4 font-mono text-xs text-text-secondary whitespace-nowrap">
                      {row.entry_date}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-text-primary">
                        {row.description || row.ui_action.replace(/_/g, " ")}
                      </p>
                      <p className="text-[11px] text-text-muted">
                        {row.medium.replace(/_/g, " ")}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-md text-[11px] font-mono",
                          row.bill_type === "pakka_billed"
                            ? "bg-info-soft text-info"
                            : "bg-surface-raised text-text-secondary"
                        )}
                      >
                        {row.bill_type === "pakka_billed" ? "Pakka" : "Kaccha"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-text-secondary">
                      {row.debit > 0 ? formatINR(row.debit) : "—"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-text-secondary">
                      {row.credit > 0 ? formatINR(row.credit) : "—"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-text-primary">
                      {formatINR(Math.abs(row.running_balance))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Cheques associated with this party */}
      {cheques.length > 0 && (
        <Card>
          <CardHeader className="border-b border-border/80 pb-3">
            <CardTitle className="text-base">PDC Cheque Register</CardTitle>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border/70">
            {cheques.map((c) => (
              <div key={c.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div>
                  <p className="font-mono font-medium">
                    #{c.cheque_number} ({c.direction})
                  </p>
                  <p className="text-xs text-text-muted">Due: {c.cheque_date}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono font-semibold tabular-nums">{formatINR(c.amount)}</p>
                  <p className="text-xs text-text-muted capitalize">{c.status.replace(/_/g, " ")}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Accrual / Kasar Modal */}
      <Dialog open={!!modalMode} onOpenChange={(o) => !o && setModalMode(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {modalMode === "bill" ? "Log Credit Bill / Order" : "Log Kasar Discount"}
            </DialogTitle>
          </DialogHeader>
          <form id="khata-modal-form" onSubmit={handleSubmitModal} className="px-6 py-3 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">Amount (INR) *</label>
              <Input
                type="number"
                min="1"
                step="0.01"
                required
                value={modalAmount}
                onChange={(e) => setModalAmount(e.target.value)}
                className="text-base sm:text-sm font-mono"
              />
            </div>

            {modalMode === "bill" && party.type === "vendor" && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">Expense Category</label>
                <select
                  value={modalCategoryId}
                  onChange={(e) => setModalCategoryId(e.target.value)}
                  className="w-full h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm text-text-primary"
                >
                  <option value="">Raw Materials (Default)</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">Bill Classification</label>
              <select
                value={modalBillType}
                onChange={(e) => setModalBillType(e.target.value as TreasuryBillingType)}
                className="w-full h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm text-text-primary"
              >
                <option value="kaccha_cash">Kaccha (Cash)</option>
                <option value="pakka_billed">Pakka (GST Billed)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">Description</label>
              <Input
                value={modalDesc}
                onChange={(e) => setModalDesc(e.target.value)}
                placeholder="Invoice # / job reference..."
                className="text-base sm:text-sm"
              />
            </div>
          </form>
          <DialogFooter className="px-6 pb-6">
            <Button variant="secondary" onClick={() => setModalMode(null)}>
              Cancel
            </Button>
            <Button type="submit" form="khata-modal-form" disabled={logEntry.isPending}>
              Save Entry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
