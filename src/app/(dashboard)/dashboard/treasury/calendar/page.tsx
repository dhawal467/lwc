"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Check, Plus, RefreshCw, X } from "lucide-react";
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
  useCreateTreasuryCheque,
  useCreateTreasuryEmi,
  usePostEmiDebit,
  useTreasuryCheques,
  useTreasuryEmis,
  useTreasuryOverview,
  useTreasuryParties,
  useUpdateTreasuryChequeStatus,
} from "@/hooks/useTreasury";
import {
  computeProjectedCashTimeline,
  formatINR,
  type TreasuryChequeInput,
  type TreasuryEmiInput,
} from "@/lib/treasury/calculations";
import { COMPANY_LABELS, type TreasuryCompanyTag } from "@/lib/treasury/types";

export default function TreasuryCalendarPage() {
  const { data: overview, isLoading: overviewLoading, isError: overviewError, refetch } = useTreasuryOverview();
  const { data: chequesData, isLoading: chequesLoading, isError: chequesError } = useTreasuryCheques();
  const { data: emisData, isLoading: emisLoading } = useTreasuryEmis();
  const { data: partiesData } = useTreasuryParties();

  const createCheque = useCreateTreasuryCheque();
  const updateChequeStatus = useUpdateTreasuryChequeStatus();
  const createEmi = useCreateTreasuryEmi();
  const postEmi = usePostEmiDebit();

  const [company, setCompany] = useState<TreasuryCompanyTag>("laxmi_wood_craft");
  const [chequeModal, setChequeModal] = useState(false);
  const [emiModal, setEmiModal] = useState(false);
  const [extendTargetId, setExtendTargetId] = useState<string | null>(null);
  const [extendDate, setExtendDate] = useState("");

  // New Cheque Draft
  const [chqDir, setChqDir] = useState<"outgoing" | "incoming">("outgoing");
  const [chqNumber, setChqNumber] = useState("");
  const [chqDate, setChqDate] = useState("");
  const [chqAmount, setChqAmount] = useState("");
  const [chqPartyId, setChqPartyId] = useState("");
  const [chqNotes, setChqNotes] = useState("");

  // New EMI Draft
  const [emiTitle, setEmiTitle] = useState("");
  const [emiAmount, setEmiAmount] = useState("");
  const [emiDay, setEmiDay] = useState("10");
  const [emiCatId, setEmiCatId] = useState("");

  const banks = useMemo(
    () => (overview?.wallets ?? []).filter((w) => w.type === "company_bank"),
    [overview?.wallets]
  );

  const selectedBank = banks.find((b) =>
    company === "laxmi_industries" ? b.code === "BANK_LI" : b.code === "BANK_LWC"
  );
  const clearedBankBalance = Number(selectedBank?.net_balance || 0);
  const currentMonth = new Date().toISOString().slice(0, 7);

  const cheques = useMemo(() => chequesData?.cheques ?? [], [chequesData?.cheques]);
  const emis = useMemo(() => emisData?.emis ?? [], [emisData?.emis]);
  const parties = useMemo(() => partiesData?.parties ?? [], [partiesData?.parties]);
  const categories = overview?.categories ?? [];

  const timeline = useMemo(() => {
    const mappedCheques: TreasuryChequeInput[] = cheques.map((c) => {
      const pObj = Array.isArray(c.party) ? c.party[0] : c.party;
      return {
        id: c.id,
        direction: c.direction,
        cheque_number: c.cheque_number,
        cheque_date: c.cheque_date,
        amount: Number(c.amount),
        company: c.company,
        party_name: pObj?.name || c.party_name || "Party",
        status: c.status,
      };
    });
    const mappedEmis: TreasuryEmiInput[] = emis.map((e) => ({
      id: e.id,
      title: e.title,
      debit_date: `${currentMonth}-${String(e.debit_day_of_month).padStart(2, "0")}`,
      amount: Number(e.amount),
      company: e.company,
      posted_this_month:
        typeof e.last_posted_month === "string" &&
        e.last_posted_month.startsWith(currentMonth),
    }));
    return computeProjectedCashTimeline(
      clearedBankBalance,
      company,
      mappedCheques,
      mappedEmis
    );
  }, [clearedBankBalance, company, cheques, emis, currentMonth]);

  const incomingCheques = cheques.filter(
    (c) =>
      c.company === company &&
      c.direction === "incoming" &&
      ["issued_received", "deposited", "extended"].includes(c.status)
  );

  const companyEmis = emis.filter((e) => e.company === company);

  const handleCreateCheque = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBank?.node_id) {
      toast.error("Company bank account is still loading");
      return;
    }
    createCheque.mutate(
      {
        direction: chqDir,
        cheque_number: chqNumber.trim(),
        cheque_date: chqDate,
        amount: Number(chqAmount),
        company,
        company_bank_node_id: selectedBank.node_id,
        party_node_id: chqPartyId,
        notes: chqNotes.trim() || null,
      },
      {
        onSuccess: () => {
          setChequeModal(false);
          setChqNumber("");
          setChqAmount("");
          setChqNotes("");
        },
      }
    );
  };

  const handleCreateEmi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBank?.node_id) {
      toast.error("Company bank account is still loading");
      return;
    }
    createEmi.mutate(
      {
        title: emiTitle.trim(),
        amount: Number(emiAmount),
        debit_day_of_month: Number(emiDay),
        company,
        company_bank_node_id: selectedBank.node_id,
        expense_category_node_id: emiCatId || categories[0]?.id,
      },
      {
        onSuccess: () => {
          setEmiModal(false);
          setEmiTitle("");
          setEmiAmount("");
        },
      }
    );
  };

  if (overviewLoading || chequesLoading || emisLoading) {
    return (
      <div className="max-w-7xl mx-auto space-y-4">
        <div className="h-16 rounded-2xl bg-surface border border-border animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-72 rounded-2xl bg-surface border border-border animate-pulse" />
          <div className="lg:col-span-5 h-72 rounded-2xl bg-surface border border-border animate-pulse" />
        </div>
      </div>
    );
  }

  if (overviewError || chequesError) {
    return (
      <Card className="max-w-lg mx-auto mt-10">
        <CardContent className="p-8 text-center space-y-3">
          <p className="text-sm text-danger">Failed to load cheque and EMI schedule.</p>
          <Button variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-20 lg:pb-10">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
            PDC Cheque &amp; EMI Cash Forecast
          </h1>
          <p className="text-sm text-text-secondary">
            Post-dated cheques stay isolated from ledger balances until cleared, flagging shortfall dates early.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-xl border border-border bg-surface/80 text-xs font-medium">
            {(["laxmi_wood_craft", "laxmi_industries"] as const).map((comp) => (
              <button
                key={comp}
                type="button"
                onClick={() => setCompany(comp)}
                className={cn(
                  "px-3 min-h-[34px] rounded-lg transition-colors",
                  company === comp
                    ? "bg-primary text-primary-text font-semibold"
                    : "text-text-secondary hover:text-text-primary"
                )}
              >
                {COMPANY_LABELS[comp]}
              </button>
            ))}
          </div>

          <Button onClick={() => setChequeModal(true)} size="sm" className="gap-1.5">
            <Plus className="w-4 h-4" />
            <span>Add PDC Cheque</span>
          </Button>
          {overview?.isAdmin && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEmiModal(true)}
              className="gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add EMI</span>
            </Button>
          )}
        </div>
      </div>

      {/* Current Account Position & Shortfall Status */}
      <div className="rounded-2xl border border-border/80 bg-surface/80 backdrop-blur-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border/80">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-text-secondary">Cleared Current Bank</p>
          <p className="text-[length:var(--text-kpi)] font-mono font-semibold tabular-nums text-text-primary">
            {formatINR(clearedBankBalance)}
          </p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-text-secondary">Expected Incoming PDCs</p>
          <p className="text-[length:var(--text-kpi)] font-mono font-semibold tabular-nums text-success">
            {formatINR(incomingCheques.reduce((s, c) => s + Number(c.amount), 0))}
          </p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-text-secondary">Forecast Status</p>
          {timeline.has_shortfall ? (
            <p className="text-lg font-mono font-semibold text-danger tabular-nums flex items-center gap-2 pt-1">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Shortfall -{formatINR(timeline.max_shortfall_amount)}</span>
            </p>
          ) : (
            <p className="text-lg font-semibold text-success pt-1">Covered for all scheduled items</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Outgoing Cash Obligations Waterfall */}
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-border/80 pb-4">
            <CardTitle className="text-lg">
              Outgoing PDC &amp; EMI Cash Waterfall
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border/80">
            {timeline.items.length === 0 ? (
              <div className="p-10 text-center text-sm text-text-muted">
                No pending outgoing cheques or unposted EMIs for {COMPANY_LABELS[company]}.
              </div>
            ) : (
              timeline.items.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "p-5 space-y-3",
                    item.is_shortfall ? "bg-danger-soft/35" : ""
                  )}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-text-muted">{item.date}</p>
                      <p className="text-sm font-semibold text-text-primary truncate mt-0.5">
                        {item.title}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-mono font-semibold text-danger tabular-nums">
                        -{formatINR(item.amount)}
                      </p>
                      <p
                        className={cn(
                          "text-xs font-mono tabular-nums",
                          item.is_shortfall ? "text-danger font-bold" : "text-text-muted"
                        )}
                      >
                        Projected: {formatINR(item.projected_after)}
                      </p>
                    </div>
                  </div>

                  {item.kind === "cheque" ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={updateChequeStatus.isPending}
                        onClick={() =>
                          updateChequeStatus.mutate({ id: item.id, status: "cleared" })
                        }
                        className="h-8 gap-1 text-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark Cleared</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={updateChequeStatus.isPending}
                        onClick={() => {
                          setExtendTargetId(item.id);
                          setExtendDate(item.date);
                        }}
                        className="h-8 gap-1 text-xs"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Extend Date</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={updateChequeStatus.isPending}
                        onClick={() =>
                          updateChequeStatus.mutate({
                            id: item.id,
                            status: "bounced",
                            notes: "Marked bounced in calendar",
                          })
                        }
                        className="h-8 gap-1 text-xs"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Bounced</span>
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={postEmi.isPending}
                      onClick={() => postEmi.mutate(item.id)}
                      className="h-8 text-xs"
                    >
                      Post This Month&apos;s EMI Debit
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Expected Incoming Cheques & Active EMIs */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader className="border-b border-border/80 pb-3">
              <CardTitle className="text-base">Expected Incoming PDCs</CardTitle>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-border/80">
              {incomingCheques.length === 0 ? (
                <div className="p-6 text-center text-xs text-text-muted">
                  No pending incoming client cheques.
                </div>
              ) : (
                incomingCheques.map((c) => {
                  const pObj = Array.isArray(c.party) ? c.party[0] : c.party;
                  const partyName = pObj?.name || c.party_name || "Client";
                  return (
                    <div key={c.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          #{c.cheque_number} · {partyName}
                        </p>
                        <p className="text-xs text-text-muted">Expected: {c.cheque_date}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-mono font-semibold text-success tabular-nums">
                          +{formatINR(c.amount)}
                        </span>
                        <Button
                          size="sm"
                          disabled={updateChequeStatus.isPending}
                          onClick={() =>
                            updateChequeStatus.mutate({ id: c.id, status: "cleared" })
                          }
                          className="h-8 text-xs"
                        >
                          Clear
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-border/80 pb-3">
              <CardTitle className="text-base">Recurring Monthly EMIs</CardTitle>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-border/80">
              {companyEmis.length === 0 ? (
                <div className="p-6 text-center text-xs text-text-muted">
                  No recurring EMIs configured.
                </div>
              ) : (
                companyEmis.map((e) => {
                  const posted =
                    typeof e.last_posted_month === "string" &&
                    e.last_posted_month.startsWith(currentMonth);
                  return (
                    <div key={e.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{e.title}</p>
                        <p className="text-xs text-text-muted">
                          Day {e.debit_day_of_month} monthly ·{" "}
                          {posted ? "Posted this month" : "Pending debit"}
                        </p>
                      </div>
                      <p className="text-sm font-mono font-semibold tabular-nums shrink-0">
                        {formatINR(e.amount)}
                      </p>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Add PDC Modal */}
      <Dialog open={chequeModal} onOpenChange={setChequeModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Register Post-Dated Cheque</DialogTitle>
          </DialogHeader>
          <form id="pdc-form" onSubmit={handleCreateCheque} className="px-6 py-3 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">Direction</label>
                <select
                  value={chqDir}
                  onChange={(e) => setChqDir(e.target.value as "outgoing" | "incoming")}
                  className="w-full h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm"
                >
                  <option value="outgoing">Outgoing (Vendor)</option>
                  <option value="incoming">Incoming (Client)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">Cheque # *</label>
                <Input
                  required
                  value={chqNumber}
                  onChange={(e) => setChqNumber(e.target.value)}
                  placeholder="004521"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">Cheque Date *</label>
                <Input
                  type="date"
                  required
                  value={chqDate}
                  onChange={(e) => setChqDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">Amount (INR) *</label>
                <Input
                  type="number"
                  min="1"
                  required
                  value={chqAmount}
                  onChange={(e) => setChqAmount(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">Party Account *</label>
              <select
                required
                value={chqPartyId}
                onChange={(e) => setChqPartyId(e.target.value)}
                className="w-full h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm"
              >
                <option value="">Select party...</option>
                {parties.map((p) => (
                  <option key={p.node_id} value={p.node_id}>
                    {p.name} ({p.type})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">Notes</label>
              <Input
                value={chqNotes}
                onChange={(e) => setChqNotes(e.target.value)}
                placeholder="Timber supply batch / order ref"
              />
            </div>
          </form>
          <DialogFooter className="px-6 pb-6">
            <Button variant="secondary" onClick={() => setChequeModal(false)}>
              Cancel
            </Button>
            <Button type="submit" form="pdc-form" disabled={createCheque.isPending}>
              Save PDC Cheque
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Extend Cheque Date Modal */}
      <Dialog open={!!extendTargetId} onOpenChange={(o) => !o && setExtendTargetId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Extend Cheque Presentation Date</DialogTitle>
          </DialogHeader>
          <div className="px-6 py-3">
            <Input
              type="date"
              value={extendDate}
              onChange={(e) => setExtendDate(e.target.value)}
            />
          </div>
          <DialogFooter className="px-6 pb-6">
            <Button variant="secondary" onClick={() => setExtendTargetId(null)}>
              Cancel
            </Button>
            <Button
              disabled={updateChequeStatus.isPending || !extendDate}
              onClick={() => {
                if (!extendTargetId || !extendDate) return;
                updateChequeStatus.mutate(
                  { id: extendTargetId, status: "extended", new_date: extendDate },
                  { onSuccess: () => setExtendTargetId(null) }
                );
              }}
            >
              Update Date
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add EMI Modal */}
      <Dialog open={emiModal} onOpenChange={setEmiModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Recurring Monthly EMI</DialogTitle>
          </DialogHeader>
          <form id="emi-form" onSubmit={handleCreateEmi} className="px-6 py-3 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">EMI Title *</label>
              <Input
                required
                value={emiTitle}
                onChange={(e) => setEmiTitle(e.target.value)}
                placeholder="Panel Saw Machinery Loan"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">Monthly Amount *</label>
                <Input
                  type="number"
                  min="1"
                  required
                  value={emiAmount}
                  onChange={(e) => setEmiAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">Day of Month (1–31)</label>
                <Input
                  type="number"
                  min="1"
                  max="31"
                  required
                  value={emiDay}
                  onChange={(e) => setEmiDay(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">Expense Category</label>
              <select
                value={emiCatId || categories[0]?.id || ""}
                onChange={(e) => setEmiCatId(e.target.value)}
                className="w-full h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </form>
          <DialogFooter className="px-6 pb-6">
            <Button variant="secondary" onClick={() => setEmiModal(false)}>
              Cancel
            </Button>
            <Button type="submit" form="emi-form" disabled={createEmi.isPending}>
              Save EMI
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
