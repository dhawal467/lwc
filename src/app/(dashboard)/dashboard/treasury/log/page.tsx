"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, AlertTriangle, Loader2, Camera, X } from "lucide-react";
import { uploadPrivateReceipt } from "@/lib/upload";
import { validateImageFile } from "@/lib/security/uploads";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  useLogTreasuryEntry,
  useTreasuryOverview,
  useTreasuryParties,
} from "@/hooks/useTreasury";
import { formatINR } from "@/lib/treasury/calculations";
import { getTodayIST } from "@/lib/date";
import type {
  TreasuryBillingType,
  TreasuryCompanyTag,
  TreasuryPaymentMedium,
} from "@/lib/treasury/types";

type LoggerTab =
  | "spot_expense"
  | "money_in"
  | "party_payment"
  | "wallet_transfer"
  | "personal_draw";

const TABS: Array<{ id: LoggerTab; label: string }> = [
  { id: "spot_expense", label: "Expense" },
  { id: "money_in", label: "Money In" },
  { id: "party_payment", label: "Party Pay" },
  { id: "wallet_transfer", label: "Transfer" },
  { id: "personal_draw", label: "Draw" },
];

export default function TreasuryFastLogPage() {
  const { data: overview, isLoading: overviewLoading, isError: overviewError, refetch } = useTreasuryOverview();
  const { data: partiesData } = useTreasuryParties();
  const logMutation = useLogTreasuryEntry();

  const [tab, setTab] = useState<LoggerTab>("spot_expense");
  const [amount, setAmount] = useState("");
  const [kasarAmount, setKasarAmount] = useState("");
  const [walletId, setWalletId] = useState("");
  const [targetWalletId, setTargetWalletId] = useState("");
  const [drawNodeId, setDrawNodeId] = useState("");
  const [partyId, setPartyId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [behalfWalletId, setBehalfWalletId] = useState("");
  const [medium, setMedium] = useState<TreasuryPaymentMedium>("cash");
  const [company, setCompany] = useState<TreasuryCompanyTag>("laxmi_wood_craft");
  const [billType, setBillType] = useState<TreasuryBillingType>("kaccha_cash");
  const [description, setDescription] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptUploading, setReceiptUploading] = useState(false);
  const [entryDate, setEntryDate] = useState(getTodayIST());
  const [duplicateWarning, setDuplicateWarning] = useState<{
    logged_by_name: string;
    created_at: string;
  } | null>(null);
  const [checkingDup, setCheckingDup] = useState(false);

  const wallets = useMemo(
    () =>
      (overview?.wallets ?? []).filter(
        (w) =>
          w.type === "person_wallet" ||
          w.type === "office_safe" ||
          w.type === "company_bank"
      ),
    [overview?.wallets]
  );

  const drawNodes = useMemo(
    () => (overview?.wallets ?? []).filter((w) => w.type === "personal_draw"),
    [overview?.wallets]
  );

  const categories = overview?.categories ?? [];
  const parties = useMemo(() => partiesData?.parties ?? [], [partiesData?.parties]);

  const filteredParties = useMemo(() => {
    if (tab === "money_in") return parties.filter((p) => p.type === "client");
    if (tab === "party_payment") {
      return parties.filter((p) => p.type === "vendor" || p.type === "karigar");
    }
    if (tab === "spot_expense") {
      return parties.filter((p) => p.type === "vendor" || p.type === "karigar");
    }
    return parties;
  }, [parties, tab]);

  const effectiveWalletId = walletId || wallets[0]?.node_id || "";
  const selectedSourceWallet = wallets.find((w) => w.node_id === effectiveWalletId);
  const effectiveMedium: TreasuryPaymentMedium =
    selectedSourceWallet?.type === "office_safe"
      ? "cash"
      : selectedSourceWallet?.type === "company_bank"
      ? "bank_upi"
      : medium;
  const effectiveCategoryId = categoryId || categories[0]?.id || "";
  const effectiveDrawId = drawNodeId || drawNodes[0]?.node_id || "";

  const submitEntry = async () => {
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      toast.error("Enter a valid positive amount");
      return;
    }

    let from_node_id = effectiveWalletId;
    let to_node_id = effectiveCategoryId;

    if (tab === "money_in") {
      from_node_id = partyId;
      to_node_id = effectiveWalletId;
    } else if (tab === "party_payment") {
      from_node_id = effectiveWalletId;
      to_node_id = partyId;
    } else if (tab === "wallet_transfer") {
      from_node_id = effectiveWalletId;
      to_node_id = targetWalletId;
    } else if (tab === "personal_draw") {
      from_node_id = effectiveWalletId;
      to_node_id = effectiveDrawId;
    }

    if (!from_node_id || !to_node_id || from_node_id === to_node_id) {
      toast.error("Select valid distinct source and destination accounts");
      return;
    }

    let uploadedReceiptRef: string | null = null;
    if (receiptFile) {
      setReceiptUploading(true);
      try {
        const cleanName = receiptFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const objectPath = `${entryDate}/${Date.now()}_${cleanName}`;
        uploadedReceiptRef = await uploadPrivateReceipt(receiptFile, objectPath);
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Failed to upload receipt photo");
        setReceiptUploading(false);
        return;
      } finally {
        setReceiptUploading(false);
      }
    }

    logMutation.mutate(
      {
        ui_action: tab,
        from_node_id,
        to_node_id,
        vendor_node_id: tab === "spot_expense" && partyId ? partyId : null,
        kasar_amount: Number(kasarAmount) || 0,
        amount: numAmount,
        medium: effectiveMedium,
        company,
        bill_type: billType,
        description: description.trim() || null,
        receipt_url: uploadedReceiptRef,
        on_behalf_of_node_id: behalfWalletId || null,
        entry_date: entryDate,
      },
      {
        onSuccess: () => {
          setAmount("");
          setKasarAmount("");
          setDescription("");
          setReceiptFile(null);
          setPartyId("");
          setTargetWalletId("");
          setDuplicateWarning(null);
        },
      }
    );
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) return;

    const dupNode =
      tab === "money_in" || tab === "party_payment" || tab === "spot_expense"
        ? partyId
        : tab === "wallet_transfer"
        ? targetWalletId
        : effectiveDrawId;

    if (dupNode) {
      setCheckingDup(true);
      try {
        const res = await fetch("/api/treasury/check-duplicate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount: numAmount, target_node_id: dupNode }),
        });
        const check = await res.json();
        if (check.is_duplicate && check.existing_tx) {
          setDuplicateWarning(check.existing_tx);
          setCheckingDup(false);
          return;
        }
      } catch {
        // Proceed if duplicate check fails silently
      } finally {
        setCheckingDup(false);
      }
    }

    await submitEntry();
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-20 lg:pb-10">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/treasury">
          <Button variant="secondary" size="icon" aria-label="Back to Treasury Hub">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
            Fast Entry Logger
          </h1>
          <p className="text-sm text-text-secondary">
            Double-entry posting across wallets, Office Tijori, parties, and expense categories.
          </p>
        </div>
      </div>

      {/* 5-Tab Transaction Type Selector */}
      {overviewLoading ? (
        <div className="h-64 rounded-2xl bg-surface border border-border animate-pulse" />
      ) : overviewError ? (
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <p className="text-sm text-danger">Unable to load Treasury wallets and categories.</p>
            <Button variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : (
      <>
      <div
        role="tablist"
        aria-label="Transaction type"
        className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1.5 rounded-2xl border border-border bg-surface/80 backdrop-blur-md"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => {
              setTab(t.id);
              setPartyId("");
              setTargetWalletId("");
            }}
            className={cn(
              "min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-medium transition-colors",
              tab === t.id
                ? "bg-primary text-primary-text font-semibold"
                : "text-text-secondary hover:text-text-primary hover:bg-surface-raised/60"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Card>
        <CardHeader className="border-b border-border/80 pb-4">
          <CardTitle className="text-lg">
            {TABS.find((t) => t.id === tab)?.label} Details
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 sm:p-6">
          <form onSubmit={handleFormSubmit} className="space-y-5">
            {/* Amount + Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">
                  Amount (INR) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-lg text-text-muted">
                    ₹
                  </span>
                  <Input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0"
                    className="pl-8 h-12 text-xl font-mono font-semibold"
                  />
                </div>
                {tab === "spot_expense" && Number(amount) > 500 && (
                  <p className="text-xs text-warning font-medium">
                    Over ₹500: Entry records cash outflow immediately and routes to Admin Approvals.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">
                  Entry Date *
                </label>
                <Input
                  type="date"
                  required
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="h-12 text-base sm:text-sm"
                />
              </div>
            </div>

            {/* Wallet / Account Select */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">
                  {tab === "money_in"
                    ? "Receiving Wallet / Bank *"
                    : "Source Wallet / Tijori / Bank *"}
                </label>
                <select
                  value={effectiveWalletId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setWalletId(nextId);
                    if (targetWalletId === nextId) setTargetWalletId("");
                    const found = wallets.find((w) => w.node_id === nextId);
                    if (found?.type === "office_safe") {
                      setMedium("cash");
                      setBillType("kaccha_cash");
                    } else if (found?.type === "company_bank") {
                      setMedium("bank_upi");
                      setBillType("pakka_billed");
                    }
                  }}
                  required
                  className="w-full h-11 rounded-xl border border-border bg-surface-raised px-3 text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  {wallets.map((w) => (
                    <option key={w.node_id} value={w.node_id}>
                      {w.name} ({formatINR(w.net_balance)})
                    </option>
                  ))}
                </select>
              </div>

              {tab === "wallet_transfer" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-secondary">
                    Destination Wallet / Bank *
                  </label>
                  <select
                    value={targetWalletId}
                    onChange={(e) => setTargetWalletId(e.target.value)}
                    required
                    className="w-full h-11 rounded-xl border border-border bg-surface-raised px-3 text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <option value="">Select destination...</option>
                    {wallets
                      .filter((w) => w.node_id !== effectiveWalletId)
                      .map((w) => (
                        <option key={w.node_id} value={w.node_id}>
                          {w.name} ({formatINR(w.net_balance)})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {tab === "personal_draw" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-secondary">
                    Personal Draw Ledger *
                  </label>
                  <select
                    value={effectiveDrawId}
                    onChange={(e) => setDrawNodeId(e.target.value)}
                    required
                    className="w-full h-11 rounded-xl border border-border bg-surface-raised px-3 text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    {drawNodes.map((d) => (
                      <option key={d.node_id} value={d.node_id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(tab === "money_in" || tab === "party_payment" || tab === "spot_expense") && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-secondary">
                    {tab === "spot_expense"
                      ? "Vendor / Karigar (Optional)"
                      : "Select Party Account *"}
                  </label>
                  <select
                    value={partyId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setPartyId(id);
                      const found = parties.find((p) => p.node_id === id);
                      if (found) {
                        setCompany(found.default_company);
                        if (found.default_category_id) {
                          setCategoryId(found.default_category_id);
                        }
                      }
                    }}
                    required={tab === "money_in" || tab === "party_payment"}
                    className="w-full h-11 rounded-xl border border-border bg-surface-raised px-3 text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <option value="">
                      {tab === "spot_expense"
                        ? "-- Direct Expense (No Vendor) --"
                        : "-- Select Party --"}
                    </option>
                    {filteredParties.map((p) => (
                      <option key={p.node_id} value={p.node_id}>
                        {p.name} ({p.type})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Category (Spot Expense) + On Behalf Of */}
            {tab === "spot_expense" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-secondary">
                    Expense Category *
                  </label>
                  <select
                    value={effectiveCategoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    required
                    className="w-full h-11 rounded-xl border border-border bg-surface-raised px-3 text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-secondary">
                    Spender / On Behalf Of
                  </label>
                  <select
                    value={behalfWalletId}
                    onChange={(e) => setBehalfWalletId(e.target.value)}
                    className="w-full h-11 rounded-xl border border-border bg-surface-raised px-3 text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <option value="">Same as source wallet</option>
                    {wallets.map((w) => (
                      <option key={w.node_id} value={w.node_id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Inline Kasar Settlement Discount */}
            {(tab === "money_in" || tab === "party_payment") && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">
                  Optional Kasar / Settlement Discount (₹)
                </label>
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={kasarAmount}
                  onChange={(e) => setKasarAmount(e.target.value)}
                  placeholder="0 (if settling account with rounding discount)"
                  className="text-base sm:text-sm"
                />
              </div>
            )}

            {/* Medium, Company, Bill Type */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">
                  Payment Medium
                </label>
                <select
                  value={effectiveMedium}
                  disabled={
                    selectedSourceWallet?.type === "office_safe" ||
                    selectedSourceWallet?.type === "company_bank"
                  }
                  onChange={(e) => {
                    const m = e.target.value as TreasuryPaymentMedium;
                    setMedium(m);
                    if (m === "cash") setBillType("kaccha_cash");
                  }}
                  className="w-full h-11 rounded-xl border border-border bg-surface-raised px-3 text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-70"
                >
                  <option value="cash">Cash</option>
                  <option value="bank_upi">Bank / UPI</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">
                  Company Entity
                </label>
                <select
                  value={company}
                  onChange={(e) => setCompany(e.target.value as TreasuryCompanyTag)}
                  className="w-full h-11 rounded-xl border border-border bg-surface-raised px-3 text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  <option value="laxmi_wood_craft">Laxmi Wood Craft</option>
                  <option value="laxmi_industries">Laxmi Industries</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">
                  Billing Classification
                </label>
                <select
                  value={billType}
                  onChange={(e) => setBillType(e.target.value as TreasuryBillingType)}
                  className="w-full h-11 rounded-xl border border-border bg-surface-raised px-3 text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  <option value="kaccha_cash">Kaccha (Cash)</option>
                  <option value="pakka_billed">Pakka (GST Billed)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">
                Notes / Bill Reference
              </label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Timber lot #12, tempo freight, customer ref..."
                className="text-base sm:text-sm"
              />
            </div>

            {/* Optional Private Bill Receipt Photo */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-secondary">
                Attach Bill Receipt (Optional · Private proof for approvals)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-dashed border-border hover:border-primary/60 bg-surface-raised/60 text-xs font-semibold text-text-primary cursor-pointer transition-colors">
                  <Camera className="w-4 h-4 text-primary shrink-0" />
                  <span>{receiptFile ? "Replace Bill Photo" : "Upload Bill Photo (<= 5 MB)"}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const check = validateImageFile(f);
                      if (!check.ok) {
                        toast.error(check.error);
                        e.target.value = "";
                        return;
                      }
                      setReceiptFile(f);
                    }}
                  />
                </label>

                {receiptFile && (
                  <div className="flex items-center gap-2 px-3 min-h-[44px] max-w-full rounded-xl border border-border bg-surface-raised text-xs">
                    <span className="font-mono text-text-primary truncate max-w-[190px] sm:max-w-[260px]">
                      {receiptFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReceiptFile(null)}
                      aria-label="Remove receipt photo"
                      className="w-8 h-8 flex items-center justify-center rounded-lg text-text-muted hover:text-danger hover:bg-danger-soft transition-colors shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={logMutation.isPending || checkingDup || receiptUploading}
              className="w-full gap-2"
            >
              {(logMutation.isPending || checkingDup || receiptUploading) && (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              <span>{receiptUploading ? "Uploading Bill Proof..." : "Post Entry to Ledger"}</span>
            </Button>
          </form>
        </CardContent>
      </Card>
      </>
      )}

      {/* Duplicate Warning Modal */}
      <Dialog
        open={!!duplicateWarning}
        onOpenChange={(o) => !o && setDuplicateWarning(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-danger">
              <AlertTriangle className="w-5 h-5" />
              <span>Possible Duplicate Payment</span>
            </DialogTitle>
            <DialogDescription>
              <strong>{duplicateWarning?.logged_by_name}</strong> already logged{" "}
              <strong>{formatINR(Number(amount) || 0)}</strong> for this party today. Save again only if this is a separate transaction.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="px-6 pb-6">
            <Button variant="secondary" onClick={() => setDuplicateWarning(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={logMutation.isPending}
              onClick={() => submitEntry()}
            >
              Yes, Different Transaction
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
