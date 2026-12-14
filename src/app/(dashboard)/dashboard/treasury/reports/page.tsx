"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeftRight, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  useLogTreasuryEntry,
  useTreasuryOverview,
  useTreasuryReports,
} from "@/hooks/useTreasury";
import { formatINR } from "@/lib/treasury/calculations";
import { COMPANY_LABELS } from "@/lib/treasury/types";

type ReportTab = "categories" | "personal_draws" | "inter_company";

export default function TreasuryReportsPage() {
  const { data: overview } = useTreasuryOverview();
  const { data: reports, isLoading, isError, refetch } = useTreasuryReports();
  const logEntry = useLogTreasuryEntry();

  const [tab, setTab] = useState<ReportTab>("categories");
  const [transferDir, setTransferDir] = useState<"LI_TO_LWC" | "LWC_TO_LI">("LWC_TO_LI");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferNotes, setTransferNotes] = useState("");

  const banks = useMemo(
    () => (overview?.wallets ?? []).filter((w) => w.type === "company_bank"),
    [overview?.wallets]
  );

  const bankLI = banks.find((b) => b.code === "BANK_LI");
  const bankLWC = banks.find((b) => b.code === "BANK_LWC");

  const handleInterCompanyTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(transferAmount);
    if (!bankLI?.node_id || !bankLWC?.node_id) {
      toast.error("Company bank accounts are still loading");
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) return;

    const fromId = transferDir === "LI_TO_LWC" ? bankLI.node_id : bankLWC.node_id;
    const toId = transferDir === "LI_TO_LWC" ? bankLWC.node_id : bankLI.node_id;

    logEntry.mutate(
      {
        ui_action: "inter_company",
        from_node_id: fromId,
        to_node_id: toId,
        amount: amt,
        medium: "bank_upi",
        company: transferDir === "LI_TO_LWC" ? "laxmi_industries" : "laxmi_wood_craft",
        bill_type: "pakka_billed",
        description: transferNotes.trim() || "Inter-Company Bank Transfer",
      },
      {
        onSuccess: () => {
          setTransferAmount("");
          setTransferNotes("");
        },
      }
    );
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-20 lg:pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
            Treasury Reports &amp; Transfers
          </h1>
          <p className="text-sm text-text-secondary">
            Approved category expenses (Pakka vs Kaccha), Personal Draws, and Laxmi Industries ↔ Laxmi Wood Craft bank transfers.
          </p>
        </div>

        {overview?.isAdmin && (
          <Link href="/dashboard/treasury/setup">
            <Button variant="secondary" size="sm" className="gap-1.5">
              <Settings2 className="w-4 h-4" />
              <span>Opening Setup Wizard</span>
            </Button>
          </Link>
        )}
      </div>

      {/* Tabs */}
      <div className="inline-flex p-1 rounded-xl border border-border bg-surface/80 text-xs font-medium">
        {[
          { id: "categories", label: "Expense Categories" },
          { id: "personal_draws", label: "Personal Draws" },
          { id: "inter_company", label: "Inter-Company Transfers" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as ReportTab)}
            className={cn(
              "px-4 min-h-[36px] rounded-lg transition-colors",
              tab === t.id
                ? "bg-primary text-primary-text font-semibold"
                : "text-text-secondary hover:text-text-primary"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-sm text-text-muted">Loading analytics...</div>
      ) : isError ? (
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <p className="text-sm text-danger">Unable to load Treasury analytics.</p>
            <Button variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : tab === "categories" ? (
        <Card>
          <CardHeader className="border-b border-border/80 pb-4">
            <CardTitle className="text-lg">Monthly Category Spend</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {(reports?.categoryExpenses ?? []).length === 0 ? (
              <div className="p-10 text-center text-sm text-text-muted">
                No approved category expenses logged yet.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/80 text-xs text-text-muted text-left">
                    <th className="py-3 px-4 font-medium">Category</th>
                    <th className="py-3 px-4 font-medium">Company</th>
                    <th className="py-3 px-4 font-medium">Month</th>
                    <th className="py-3 px-4 font-medium text-right">Pakka</th>
                    <th className="py-3 px-4 font-medium text-right">Kaccha</th>
                    <th className="py-3 px-4 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {reports?.categoryExpenses.map((row, idx) => (
                    <tr key={`${row.category_id}-${idx}`}>
                      <td className="py-3 px-4 font-medium text-text-primary">
                        {row.category_name}
                      </td>
                      <td className="py-3 px-4 text-xs text-text-secondary">
                        {COMPANY_LABELS[row.company]}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-text-muted">
                        {row.expense_month.slice(0, 7)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-text-secondary">
                        {formatINR(row.pakka_amount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-text-secondary">
                        {formatINR(row.kaccha_amount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-text-primary">
                        {formatINR(row.total_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      ) : tab === "personal_draws" ? (
        <Card>
          <CardHeader className="border-b border-border/80 pb-4">
            <CardTitle className="text-lg">Member Personal Draws (Owed to Company)</CardTitle>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border/80">
            {(reports?.personalDraws ?? []).map((draw) => (
              <div key={draw.node_id} className="px-5 py-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-text-primary">{draw.name}</p>
                  <p className="text-xs text-text-muted">
                    Cash: {formatINR(draw.cash_balance)} · Bank: {formatINR(draw.bank_balance)}
                  </p>
                </div>
                <p className="text-base font-mono font-semibold tabular-nums text-text-primary">
                  {formatINR(draw.net_balance)}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-5">
            <CardHeader className="border-b border-border/80 pb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-primary" />
                <span>Log Inter-Company Bank Transfer</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5">
              <form onSubmit={handleInterCompanyTransfer} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-secondary">Direction</label>
                  <select
                    value={transferDir}
                    onChange={(e) =>
                      setTransferDir(e.target.value as "LI_TO_LWC" | "LWC_TO_LI")
                    }
                    className="w-full h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm"
                  >
                    <option value="LWC_TO_LI">Laxmi Wood Craft → Laxmi Industries</option>
                    <option value="LI_TO_LWC">Laxmi Industries → Laxmi Wood Craft</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-secondary">Amount (INR) *</label>
                  <Input
                    type="number"
                    min="1"
                    required
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder="200000"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-secondary">Reason / Ref</label>
                  <Input
                    value={transferNotes}
                    onChange={(e) => setTransferNotes(e.target.value)}
                    placeholder="Cheque cover transfer"
                  />
                </div>
                <Button type="submit" disabled={logEntry.isPending} className="w-full">
                  Record Inter-Company Transfer
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="border-b border-border/80 pb-4">
              <CardTitle className="text-base">Compliance Transfer Log</CardTitle>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-border/80">
              {(reports?.interCompanyTransfers ?? []).length === 0 ? (
                <div className="p-8 text-center text-sm text-text-muted">
                  No inter-company transfers logged yet.
                </div>
              ) : (
                (reports?.interCompanyTransfers ?? []).map((tx) => (
                  <div key={tx.id} className="px-5 py-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {tx.from_bank_name} → {tx.to_bank_name}
                      </p>
                      <p className="text-xs text-text-muted truncate">
                        {tx.entry_date} · {tx.description || "Transfer"} · By {tx.logged_by_name}
                      </p>
                    </div>
                    <p className="text-sm font-mono font-semibold tabular-nums shrink-0">
                      {formatINR(tx.amount)}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
