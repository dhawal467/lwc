"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  Image as ImageIcon,
  Loader2,
  PieChart,
  Plus,
  RefreshCw,
  Scale,
  Settings2,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  useDecideTreasuryApproval,
  useTreasuryOverview,
} from "@/hooks/useTreasury";
import { formatINR } from "@/lib/treasury/calculations";
import { COMPANY_LABELS, type TreasuryCompanyTag } from "@/lib/treasury/types";

export default function TreasuryHubPage() {
  const { data, isLoading, isError, refetch } = useTreasuryOverview();
  const decideMutation = useDecideTreasuryApproval();

  const [companyFilter, setCompanyFilter] = useState<"all" | TreasuryCompanyTag>("all");
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [proofTarget, setProofTarget] = useState<{ title: string; path: string } | null>(null);
  const [proofSignedUrl, setProofSignedUrl] = useState<string | null>(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState(false);

  const loadSignedReceipt = async (path: string) => {
    setProofLoading(true);
    setProofError(false);
    setProofSignedUrl(null);
    try {
      const res = await fetch(`/api/treasury/receipt-url?path=${encodeURIComponent(path)}`);
      if (!res.ok) throw new Error("Unable to fetch receipt URL");
      const json = (await res.json()) as { url?: string };
      if (!json.url) throw new Error("Missing signed URL");
      setProofSignedUrl(json.url);
    } catch {
      setProofError(true);
    } finally {
      setProofLoading(false);
    }
  };

  const openReceiptProof = (title: string, path: string) => {
    setProofTarget({ title, path });
    void loadSignedReceipt(path);
  };

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto space-y-6 animate-pulse">
        <div className="h-14 w-72 rounded-xl bg-surface border border-border" />
        <div className="h-28 rounded-2xl bg-surface border border-border" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-96 rounded-2xl bg-surface border border-border" />
          <div className="lg:col-span-5 h-96 rounded-2xl bg-surface border border-border" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card className="max-w-2xl mx-auto mt-10">
        <CardContent className="p-8 text-center space-y-4">
          <AlertTriangle className="w-8 h-8 text-danger mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-display font-semibold">
              Unable to load Treasury Ledger
            </h2>
            <p className="text-sm text-text-secondary">
              Verify database migrations 033–035 are applied on this Supabase instance.
            </p>
          </div>
          <Button variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const wallets = data.wallets.filter((w) => w.type !== "personal_draw");
  const visibleWallets = wallets.filter(
    (w) => companyFilter === "all" || w.default_company === companyFilter
  );

  const liquidCashTotal = visibleWallets
    .filter((w) => w.type === "person_wallet" || w.type === "office_safe")
    .reduce((sum, w) => sum + Number(w.cash_balance || 0), 0);

  const personalBankTotal = visibleWallets
    .filter((w) => w.type === "person_wallet")
    .reduce((sum, w) => sum + Number(w.bank_balance || 0), 0);

  const companyBankTotal = visibleWallets
    .filter((w) => w.type === "company_bank")
    .reduce((sum, w) => sum + Number(w.net_balance || 0), 0);

  const pulseFiltered = data.todayPulse.filter(
    (p) => companyFilter === "all" || p.company === companyFilter
  );
  const todayIn = pulseFiltered.reduce((s, p) => s + Number(p.money_in_today || 0), 0);
  const todayOut = pulseFiltered.reduce((s, p) => s + Number(p.money_out_today || 0), 0);

  const pendingFiltered = data.pendingApprovals.filter(
    (a) => companyFilter === "all" || a.company === companyFilter
  );

  const handleConfirmReject = () => {
    if (!rejectTargetId) return;
    decideMutation.mutate(
      {
        entry_id: rejectTargetId,
        decision: "rejected",
        rejection_reason: rejectReason.trim() || undefined,
      },
      {
        onSuccess: () => {
          setRejectTargetId(null);
          setRejectReason("");
        },
      }
    );
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-20 lg:pb-10">
      {/* Page Title & Dual-Company Filter */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
            Family Treasury &amp; Cash Pulse
          </h1>
          <p className="text-sm text-text-secondary max-w-2xl">
            Live physical cash across wallets and Office Tijori, company bank positions, and pending expenses above ₹500.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 max-w-full">
          <div
            role="tablist"
            aria-label="Entity filter"
            className="flex flex-wrap items-center gap-1 p-1 rounded-xl border border-border bg-surface/80 backdrop-blur-md text-xs font-medium max-w-full"
          >
            {[
              { id: "all", label: "All Combined" },
              { id: "laxmi_wood_craft", label: "Laxmi Wood Craft" },
              { id: "laxmi_industries", label: "Laxmi Industries" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={companyFilter === tab.id}
                onClick={() => setCompanyFilter(tab.id as typeof companyFilter)}
                className={cn(
                  "px-2.5 sm:px-3 min-h-[34px] rounded-lg transition-colors whitespace-nowrap",
                  companyFilter === tab.id
                    ? "bg-primary text-primary-text font-semibold"
                    : "text-text-secondary hover:text-text-primary"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Link href="/dashboard/treasury/log">
            <Button className="gap-1.5 whitespace-nowrap">
              <Plus className="w-4 h-4" />
              <span>Fast Log Entry</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* Urgent Shortfall Banner */}
      {data.alerts.shortfallCount > 0 && (
        <div className="rounded-2xl border border-danger/35 bg-danger-soft/60 backdrop-blur-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-text-primary">
                Projected Cheque / EMI Shortfall Detected ({formatINR(data.alerts.maxShortfallAmount)} deficit)
              </p>
              <p className="text-xs text-text-secondary mt-0.5">
                Upcoming outgoing PDC cheques exceed cleared bank balance in {data.alerts.shortfallCount} account{data.alerts.shortfallCount > 1 ? "s" : ""}.
              </p>
            </div>
          </div>
          <Link href="/dashboard/treasury/calendar" className="shrink-0">
            <Button variant="danger" size="sm" className="gap-1.5 w-full sm:w-auto">
              <span>Inspect PDC Timeline</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* 4-Cell Consolidated Treasury Pulse */}
      <div className="rounded-2xl border border-border/80 bg-surface/80 backdrop-blur-xl shadow-[var(--shadow-sm),inset_0_1px_0_0_rgba(255,255,255,0.7)] dark:shadow-[var(--shadow-sm),inset_0_1px_0_0_rgba(255,255,255,0.06)] overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border/80">
          <div className="p-5 sm:p-6 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
              <span>Liquid Cash (Tijori + Wallets)</span>
            </div>
            <p className="text-[length:var(--text-kpi)] font-mono font-semibold text-text-primary tabular-nums">
              {formatINR(liquidCashTotal)}
            </p>
            <p className="text-xs text-text-muted">Physical cash held across holders</p>
          </div>

          <div className="p-5 sm:p-6 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
              <span className="w-1.5 h-1.5 rounded-full bg-info" />
              <span>Company Current Banks</span>
            </div>
            <p className="text-[length:var(--text-kpi)] font-mono font-semibold text-text-primary tabular-nums">
              {formatINR(companyBankTotal)}
            </p>
            <p className="text-xs text-text-muted">
              Personal account company funds: {formatINR(personalBankTotal)}
            </p>
          </div>

          <div className="p-5 sm:p-6 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              <span>Today In / Out</span>
            </div>
            <p className="text-lg sm:text-xl font-mono font-semibold tabular-nums flex items-baseline gap-2">
              <span className="text-success">+{formatINR(todayIn)}</span>
              <span className="text-text-muted text-sm">/</span>
              <span className="text-danger">-{formatINR(todayOut)}</span>
            </p>
            <p className="text-xs text-text-muted">Monetary cash &amp; bank activity today</p>
          </div>

          <div className="p-5 sm:p-6 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
              <span
                className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  pendingFiltered.length > 0 ? "bg-warning" : "bg-text-muted"
                )}
              />
              <span>Approvals Over ₹500</span>
            </div>
            <p className="text-[length:var(--text-kpi)] font-mono font-semibold text-text-primary tabular-nums">
              {pendingFiltered.length}
            </p>
            <p className="text-xs text-text-muted">
              {pendingFiltered.length === 0
                ? "All expenses cleared"
                : "Awaiting Admin confirmation"}
            </p>
          </div>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Internal Wallets + Recent Activity */}
        <div className="lg:col-span-7 space-y-6">
          <Card>
            <CardHeader className="border-b border-border/80 pb-4 flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-primary" />
                  <span>Wallets, Tijori &amp; Bank Accounts</span>
                </CardTitle>
                <p className="text-xs text-text-muted mt-1">
                  Negative balances indicate company reimbursements owed to that member
                </p>
              </div>
              <Link href="/dashboard/treasury/reconcile">
                <Button variant="secondary" size="sm" className="gap-1.5">
                  <Scale className="w-3.5 h-3.5" />
                  <span>Reconcile</span>
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {visibleWallets.length === 0 ? (
                <div className="p-8 text-center text-sm text-text-muted">
                  No accounts match this company filter.
                </div>
              ) : (
                <div className="divide-y divide-border/80">
                  {visibleWallets.map((w) => {
                    const net = Number(w.net_balance || 0);
                    return (
                      <div
                        key={w.node_id}
                        className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-surface-raised/50 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-text-primary truncate">
                            {w.name}
                          </p>
                          <p className="text-xs text-text-muted mt-0.5 truncate">
                            {COMPANY_LABELS[w.default_company]} · Cash:{" "}
                            <span className="font-mono tabular-nums text-text-secondary">
                              {formatINR(w.cash_balance)}
                            </span>
                            {w.type !== "office_safe" && (
                              <>
                                {" · "}Bank:{" "}
                                <span className="font-mono tabular-nums text-text-secondary">
                                  {formatINR(w.bank_balance)}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={cn(
                              "text-base font-mono font-semibold tabular-nums",
                              net < 0 ? "text-danger" : "text-text-primary"
                            )}
                          >
                            {formatINR(net)}
                          </p>
                          {net < 0 && (
                            <span className="text-[11px] text-danger font-medium">
                              Reimbursement due
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Ledger Entries */}
          <Card>
            <CardHeader className="border-b border-border/80 pb-4 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-lg">Recent Ledger Activity</CardTitle>
              <Link
                href="/dashboard/treasury/log"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <span>New entry</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {data.recentEntries.length === 0 ? (
                <div className="p-8 text-center space-y-3">
                  <p className="text-sm text-text-muted">
                    No treasury movements logged yet.
                  </p>
                  {data.isAdmin && (
                    <Link href="/dashboard/treasury/setup">
                      <Button variant="secondary" size="sm">
                        Run Day-1 Opening Balance Wizard
                      </Button>
                    </Link>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-border/80">
                  {data.recentEntries.map((entry) => {
                    const fromObj = Array.isArray(entry.from_node)
                      ? entry.from_node[0]
                      : entry.from_node;
                    const toObj = Array.isArray(entry.to_node)
                      ? entry.to_node[0]
                      : entry.to_node;
                    return (
                      <div
                        key={entry.id}
                        className="px-5 py-3.5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-text-primary truncate">
                            {fromObj?.name || "Source"} → {toObj?.name || "Target"}
                          </p>
                          <p className="text-xs text-text-muted truncate mt-0.5">
                            {entry.entry_date} · {entry.ui_action.replace(/_/g, " ")} ·{" "}
                            {entry.description || "Ledger entry"}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-mono font-semibold text-text-primary tabular-nums">
                            {formatINR(entry.amount)}
                          </p>
                          <span
                            className={cn(
                              "text-[11px] font-medium capitalize",
                              entry.status === "pending"
                                ? "text-warning"
                                : entry.status === "rejected"
                                ? "text-danger"
                                : "text-text-muted"
                            )}
                          >
                            {entry.status.replace(/_/g, " ")}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right 5 Cols: Pending Admin Approvals + Shortcuts */}
        <div className="lg:col-span-5 space-y-6">
          <Card className={pendingFiltered.length > 0 ? "border-warning/40" : ""}>
            <CardHeader className="border-b border-border/80 pb-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">
                  Pending Approvals (&gt; ₹500)
                </CardTitle>
                <span className="text-xs font-mono text-text-muted tabular-nums">
                  {pendingFiltered.length} open
                </span>
              </div>
              <p className="text-xs text-text-muted mt-1">
                {data.isAdmin
                  ? "Approve valid workshop spending or reject to route into the spender's Personal Draw."
                  : "Expenses over ₹500 appear here for Admin sign-off."}
              </p>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {pendingFiltered.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-border/70 bg-surface-raised/40 space-y-1">
                  <p className="text-sm font-medium text-success">
                    All high-value expenses cleared
                  </p>
                  <p className="text-xs text-text-muted">
                    Zero items waiting for Admin approval.
                  </p>
                </div>
              ) : (
                pendingFiltered.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-border bg-surface-raised/60 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-text-primary truncate">
                          {item.target_name}
                        </p>
                        <p className="text-xs text-text-muted mt-0.5 truncate">
                          {item.logged_by_name}
                          {item.on_behalf_of_name ? ` (for ${item.on_behalf_of_name})` : ""} · From{" "}
                          {item.source_name}
                        </p>
                      </div>
                      <p className="text-base font-mono font-bold text-text-primary tabular-nums shrink-0">
                        {formatINR(item.amount)}
                      </p>
                    </div>

                    {item.description && (
                      <p className="text-xs text-text-secondary bg-surface p-2.5 rounded-lg border border-border/70">
                        {item.description}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-text-muted">
                      <span>{COMPANY_LABELS[item.company]}</span>
                      <span>
                        {item.entry_date} · {item.medium.replace(/_/g, " ")}
                      </span>
                    </div>

                    {item.receipt_url && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          openReceiptProof(
                            `${item.target_name} · ${formatINR(item.amount)}`,
                            item.receipt_url as string
                          )
                        }
                        className="w-full justify-center gap-1.5 min-h-[40px]"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-primary" />
                        <span>View Bill Proof</span>
                      </Button>
                    )}

                    {data.isAdmin && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <Button
                          size="sm"
                          disabled={decideMutation.isPending}
                          onClick={() =>
                            decideMutation.mutate({
                              entry_id: item.id,
                              decision: "approved",
                            })
                          }
                          className="gap-1.5 min-h-[42px]"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={decideMutation.isPending}
                          onClick={() => setRejectTargetId(item.id)}
                          className="gap-1.5 min-h-[42px]"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject → Draw</span>
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Module Shortcuts */}
          <Card>
            <CardHeader className="border-b border-border/80 pb-3">
              <CardTitle className="text-base">Treasury Tools</CardTitle>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-border/80">
              {[
                {
                  href: "/dashboard/treasury/khata",
                  label: "Client, Vendor & Karigar Khata",
                  sub: "Pakka vs Kaccha running ledgers",
                  icon: BookOpen,
                },
                {
                  href: "/dashboard/treasury/calendar",
                  label: "PDC Cheque & EMI Calendar",
                  sub: "Clear cheques & track shortfall risks",
                  icon: Calendar,
                },
                {
                  href: "/dashboard/treasury/reconcile",
                  label: "Cash & Bank Reconciliation",
                  sub: "Count notes & align bank balances",
                  icon: Scale,
                },
                {
                  href: "/dashboard/treasury/reports",
                  label: "Expense Reports & Inter-Company",
                  sub: "Category spend, personal draws & LI <-> LWC",
                  icon: PieChart,
                },
                ...(data.isAdmin
                  ? [
                      {
                        href: "/dashboard/treasury/setup",
                        label: "Day-1 Opening Balance Wizard",
                        sub: "Seed initial wallets, parties & PDCs",
                        icon: Settings2,
                      },
                    ]
                  : []),
              ].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-surface-raised/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <link.icon className="w-4 h-4 text-primary shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-text-primary truncate">
                        {link.label}
                      </p>
                      <p className="text-xs text-text-muted truncate">{link.sub}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-text-muted shrink-0" />
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Reject Reason Modal */}
      <Dialog open={!!rejectTargetId} onOpenChange={(o) => !o && setRejectTargetId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject &amp; Convert to Personal Draw</DialogTitle>
            <DialogDescription>
              Physical cash already left the wallet. Rejecting reclassifies this outflow under the spender&apos;s Personal Draw ledger instead of deleting cash history.
            </DialogDescription>
          </DialogHeader>
          <div className="px-6 py-2">
            <Input
              placeholder="Reason (optional, e.g. personal purchase)"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="text-base sm:text-sm"
            />
          </div>
          <DialogFooter className="px-6 pb-6">
            <Button
              variant="secondary"
              onClick={() => setRejectTargetId(null)}
              disabled={decideMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirmReject}
              disabled={decideMutation.isPending}
            >
              Confirm Reject → Draw
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receipt Signed URL Proof Viewer */}
      <Dialog
        open={!!proofTarget}
        onOpenChange={(o) => {
          if (!o) {
            setProofTarget(null);
            setProofSignedUrl(null);
            setProofError(false);
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Bill Proof · {proofTarget?.title}</DialogTitle>
            <DialogDescription>
              Private signed receipt preview (expires in 5 minutes).
            </DialogDescription>
          </DialogHeader>
          <div className="px-6 pb-6">
            {proofLoading ? (
              <div className="h-64 rounded-xl border border-border bg-surface-raised flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : proofError || !proofSignedUrl ? (
              <div className="h-52 rounded-xl border border-dashed border-danger/40 bg-danger-soft/20 flex flex-col items-center justify-center gap-3 p-4 text-center">
                <p className="text-sm font-medium text-danger">
                  Receipt unavailable — Refresh
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => proofTarget && loadSignedReceipt(proofTarget.path)}
                  className="gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh Proof</span>
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={proofSignedUrl}
                  alt="Treasury bill receipt"
                  className="w-full max-h-[60vh] object-contain rounded-xl border border-border bg-surface-raised"
                  onError={() => setProofError(true)}
                />
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => proofTarget && loadSignedReceipt(proofTarget.path)}
                    className="gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh Signed Link</span>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
