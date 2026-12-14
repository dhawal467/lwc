"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  useSubmitReconciliation,
  useTreasuryOverview,
  useTreasuryReconciliations,
} from "@/hooks/useTreasury";
import { formatINR, sumDenominations } from "@/lib/treasury/calculations";

export default function TreasuryReconcilePage() {
  const { data: overview, isLoading: overviewLoading, isError: overviewError, refetch } = useTreasuryOverview();
  const { data: reconHistory } = useTreasuryReconciliations();
  const submitMutation = useSubmitReconciliation();

  const [mode, setMode] = useState<"cash" | "bank_upi">("cash");
  const [selectedNodeId, setSelectedNodeId] = useState("");
  const [actualInput, setActualInput] = useState("");
  const [shortageMode, setShortageMode] = useState<
    "expense_forgot" | "personal_draw" | "bank_charges"
  >("expense_forgot");
  const [categoryId, setCategoryId] = useState("");
  const [notes, setNotes] = useState("");

  const [n500, setN500] = useState(0);
  const [n200, setN200] = useState(0);
  const [n100, setN100] = useState(0);
  const [loose, setLoose] = useState(0);

  const wallets = useMemo(
    () =>
      (overview?.wallets ?? []).filter((w) =>
        mode === "cash"
          ? w.type === "person_wallet" || w.type === "office_safe"
          : w.type === "person_wallet" || w.type === "company_bank"
      ),
    [overview?.wallets, mode]
  );

  const selectedWallet =
    wallets.find((w) => w.node_id === selectedNodeId) || wallets[0];

  const expectedBalance = selectedWallet
    ? mode === "cash"
      ? Number(selectedWallet.cash_balance || 0)
      : Number(selectedWallet.bank_balance || 0)
    : 0;

  const actualBalance = actualInput === "" ? 0 : Number(actualInput);
  const variance = actualInput === "" ? 0 : actualBalance - expectedBalance;

  const applyDenoms = (c500: number, c200: number, c100: number, cLoose: number) => {
    setN500(c500);
    setN200(c200);
    setN100(c100);
    setLoose(cLoose);
    setActualInput(String(sumDenominations({ n500: c500, n200: c200, n100: c100, loose: cLoose })));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWallet || actualInput === "") {
      toast.error("Select an account and enter the actual counted balance");
      return;
    }

    const effectiveHandling =
      selectedWallet.type === "company_bank" ? "bank_charges" : shortageMode;

    submitMutation.mutate(
      {
        node_id: selectedWallet.node_id,
        medium: mode,
        actual_balance: actualBalance,
        shortage_handling: effectiveHandling,
        expense_category_id: categoryId || null,
        company: selectedWallet.default_company,
        notes: notes.trim() || "Scheduled Cash/Bank Reconciliation",
      },
      {
        onSuccess: () => {
          setActualInput("");
          setNotes("");
          setN500(0);
          setN200(0);
          setN100(0);
          setLoose(0);
        },
      }
    );
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20 lg:pb-10">
      <div className="space-y-1">
        <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
          Cash &amp; Bank Reconciliation
        </h1>
        <p className="text-sm text-text-secondary">
          Count physical notes in Tijori/wallets or match bank balances and post verified adjustments.
        </p>
      </div>

      {overviewLoading ? (
        <div className="h-64 rounded-2xl bg-surface border border-border animate-pulse" />
      ) : overviewError ? (
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <p className="text-sm text-danger">Unable to load wallets for reconciliation.</p>
            <Button variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-border/80 pb-4">
            <CardTitle className="text-lg flex items-center gap-2">
              <Scale className="w-4 h-4 text-primary" />
              <span>Count &amp; Reconcile Target</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 sm:p-6">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border border-border bg-surface-raised">
                {[
                  { id: "cash", label: "Physical Cash Count" },
                  { id: "bank_upi", label: "Bank / UPI Statement" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMode(m.id as "cash" | "bank_upi");
                      setSelectedNodeId("");
                      setActualInput("");
                    }}
                    className={cn(
                      "min-h-[40px] rounded-lg text-xs sm:text-sm font-medium transition-colors",
                      mode === m.id
                        ? "bg-primary text-primary-text font-semibold"
                        : "text-text-secondary hover:text-text-primary"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">
                  Select Wallet / Bank
                </label>
                <select
                  value={selectedWallet?.node_id || ""}
                  onChange={(e) => setSelectedNodeId(e.target.value)}
                  className="w-full h-11 rounded-xl border border-border bg-surface-raised px-3 text-sm"
                >
                  {wallets.map((w) => (
                    <option key={w.node_id} value={w.node_id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Expected vs Actual Box */}
              <div className="rounded-xl border border-border bg-surface-raised/60 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-text-muted">System Expected</p>
                  <p className="text-xl font-mono font-semibold tabular-nums">
                    {formatINR(expectedBalance)}
                  </p>
                </div>
                {actualInput !== "" && (
                  <div className="text-right">
                    <p className="text-xs text-text-muted">Variance</p>
                    <p
                      className={cn(
                        "text-xl font-mono font-semibold tabular-nums",
                        variance === 0
                          ? "text-success"
                          : variance > 0
                          ? "text-info"
                          : "text-danger"
                      )}
                    >
                      {variance > 0 ? "+" : ""}
                      {formatINR(variance)}
                    </p>
                  </div>
                )}
              </div>

              {/* Physical Note Calculator */}
              {mode === "cash" && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-text-secondary">
                    Quick Note Counter (Auto-sums Total Cash)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="text-[11px] text-text-muted">₹500 notes</label>
                      <Input
                        type="number"
                        min="0"
                        value={n500 || ""}
                        onChange={(e) => applyDenoms(Number(e.target.value) || 0, n200, n100, loose)}
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-text-muted">₹200 notes</label>
                      <Input
                        type="number"
                        min="0"
                        value={n200 || ""}
                        onChange={(e) => applyDenoms(n500, Number(e.target.value) || 0, n100, loose)}
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-text-muted">₹100 notes</label>
                      <Input
                        type="number"
                        min="0"
                        value={n100 || ""}
                        onChange={(e) => applyDenoms(n500, n200, Number(e.target.value) || 0, loose)}
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-text-muted">Loose ₹</label>
                      <Input
                        type="number"
                        min="0"
                        value={loose || ""}
                        onChange={(e) => applyDenoms(n500, n200, n100, Number(e.target.value) || 0)}
                        placeholder="0"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">
                  Actual Counted / Statement Balance (₹) *
                </label>
                <Input
                  type="number"
                  step="0.01"
                  required
                  value={actualInput}
                  onChange={(e) => setActualInput(e.target.value)}
                  placeholder="Enter exact balance"
                  className="h-12 text-lg font-mono font-semibold"
                />
              </div>

              {variance < 0 && selectedWallet?.type !== "company_bank" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-text-secondary">
                      Book Shortage Variance As
                    </label>
                    <select
                      value={shortageMode}
                      onChange={(e) =>
                        setShortageMode(e.target.value as typeof shortageMode)
                      }
                      className="w-full h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm"
                    >
                      <option value="expense_forgot">Unlogged Workshop Expense</option>
                      <option value="personal_draw">Personal Draw</option>
                      <option value="bank_charges">Bank Charges</option>
                    </select>
                  </div>

                  {shortageMode === "expense_forgot" && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-text-secondary">
                        Expense Category
                      </label>
                      <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="w-full h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm"
                      >
                        <option value="">Tea / Petty Cash (Default)</option>
                        {(overview?.categories ?? []).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">Notes</label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Wednesday evening Tijori count..."
                />
              </div>

              <Button type="submit" size="lg" disabled={submitMutation.isPending} className="w-full">
                Save Reconciliation &amp; Adjust Ledger
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Recent Reconciliation Audit Log */}
        <Card className="lg:col-span-5">
          <CardHeader className="border-b border-border/80 pb-3">
            <CardTitle className="text-base">Recent Reconciliations</CardTitle>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border/80">
            {(reconHistory?.reconciliations ?? []).length === 0 ? (
              <div className="p-6 text-center text-xs text-text-muted">
                No reconciliations submitted yet.
              </div>
            ) : (
              (reconHistory?.reconciliations ?? []).map((r) => (
                <div key={r.id} className="p-4 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{r.target?.name || "Account"}</p>
                    <p className="text-xs text-text-muted">
                      {r.reconcile_date} · {r.medium.replace(/_/g, " ")}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-semibold tabular-nums">
                      {formatINR(r.actual_counted_balance)}
                    </p>
                    <p
                      className={cn(
                        "text-xs font-mono tabular-nums",
                        r.difference === 0 ? "text-success" : "text-warning"
                      )}
                    >
                      Diff: {r.difference > 0 ? "+" : ""}
                      {formatINR(r.difference)}
                    </p>
                  </div>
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
