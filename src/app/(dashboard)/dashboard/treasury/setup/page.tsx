"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useSeedOpeningBalance, useTreasuryOverview } from "@/hooks/useTreasury";
import type { TreasuryCompanyTag } from "@/lib/treasury/types";

interface WalletSeedRow {
  node_code: string;
  label: string;
  cash_amount: number;
  bank_amount: number;
  company: TreasuryCompanyTag;
}

const DEFAULT_WALLET_SEEDS: WalletSeedRow[] = [
  { node_code: "SAFE_TIJORI", label: "Office Safe (Tijori)", cash_amount: 0, bank_amount: 0, company: "laxmi_wood_craft" },
  { node_code: "BANK_LWC", label: "Laxmi Wood Craft Current A/C", cash_amount: 0, bank_amount: 0, company: "laxmi_wood_craft" },
  { node_code: "BANK_LI", label: "Laxmi Industries Current A/C", cash_amount: 0, bank_amount: 0, company: "laxmi_industries" },
  { node_code: "WALLET_BHAGWANDAS", label: "Bhagwan Das Wallet", cash_amount: 0, bank_amount: 0, company: "laxmi_industries" },
  { node_code: "WALLET_LEELADHAR", label: "Leeladhar Wallet", cash_amount: 0, bank_amount: 0, company: "laxmi_wood_craft" },
  { node_code: "WALLET_KAPIL", label: "Kapil Wallet", cash_amount: 0, bank_amount: 0, company: "laxmi_industries" },
  { node_code: "WALLET_RAHUL", label: "Rahul Wallet", cash_amount: 0, bank_amount: 0, company: "laxmi_industries" },
  { node_code: "WALLET_DHAWAL", label: "Dhawal Wallet", cash_amount: 0, bank_amount: 0, company: "laxmi_wood_craft" },
];

export default function TreasuryOpeningSetupPage() {
  const router = useRouter();
  const { data: overview, isLoading, isError, refetch } = useTreasuryOverview();
  const seedMutation = useSeedOpeningBalance();

  const [wallets, setWallets] = useState<WalletSeedRow[]>(DEFAULT_WALLET_SEEDS);
  const [parties, setParties] = useState<
    Array<{
      name: string;
      type: "client" | "vendor" | "karigar";
      phone: string;
      pakka_amount: number;
      kaccha_amount: number;
      company: TreasuryCompanyTag;
    }>
  >([]);
  const [pdcs, setPdcs] = useState<
    Array<{
      direction: "outgoing" | "incoming";
      cheque_number: string;
      cheque_date: string;
      amount: number;
      company: TreasuryCompanyTag;
      bank_code: string;
      party_name: string;
      party_type: "client" | "vendor";
    }>
  >([]);

  const [partyName, setPartyName] = useState("");
  const [partyType, setPartyType] = useState<"client" | "vendor" | "karigar">("vendor");
  const [partyPakka, setPartyPakka] = useState("");
  const [partyKaccha, setPartyKaccha] = useState("");

  const [pdcNum, setPdcNum] = useState("");
  const [pdcDate, setPdcDate] = useState("");
  const [pdcAmt, setPdcAmt] = useState("");
  const [pdcParty, setPdcParty] = useState("");
  const [pdcDir, setPdcDir] = useState<"outgoing" | "incoming">("outgoing");

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="h-16 rounded-2xl bg-surface border border-border animate-pulse" />
        <div className="h-64 rounded-2xl bg-surface border border-border animate-pulse" />
      </div>
    );
  }

  if (isError || !overview) {
    return (
      <Card className="max-w-lg mx-auto mt-10">
        <CardContent className="p-8 text-center space-y-3">
          <p className="text-sm text-danger">Unable to verify Treasury permissions.</p>
          <Button variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!overview.isAdmin) {
    return (
      <Card className="max-w-lg mx-auto mt-10">
        <CardContent className="p-8 text-center text-sm text-text-secondary">
          Only Admins (Bosses) can run the Day-1 Opening Balance Setup Wizard.
        </CardContent>
      </Card>
    );
  }

  const handleSaveAll = () => {
    seedMutation.mutate(
      {
        wallet_seeds: wallets,
        party_seeds: parties,
        pdc_seeds: pdcs,
      },
      {
        onSuccess: () => router.push("/dashboard/treasury"),
      }
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-24 lg:pb-12">
      <div className="space-y-1">
        <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
          Day-1 Opening Balance Wizard
        </h1>
        <p className="text-sm text-text-secondary">
          Seed starting physical cash, personal/company bank funds, vendor/client balances, and existing post-dated cheques.
        </p>
      </div>

      {/* Step 1: Wallets & Banks */}
      <Card>
        <CardHeader className="border-b border-border/80 pb-4">
          <CardTitle className="text-base">1. Initial Wallets, Tijori &amp; Bank Positions</CardTitle>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/80">
          {wallets.map((w, idx) => (
            <div
              key={w.node_code}
              className="p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
            >
              <div className="sm:col-span-5">
                <p className="text-sm font-medium">{w.label}</p>
                <p className="text-xs text-text-muted">{w.node_code}</p>
              </div>
              <div className="sm:col-span-3">
                <label className="text-[11px] text-text-muted">Cash (₹)</label>
                <Input
                  type="number"
                  value={w.cash_amount || ""}
                  disabled={w.node_code.startsWith("BANK_")}
                  placeholder="0"
                  onChange={(e) => {
                    const next = [...wallets];
                    next[idx] = { ...w, cash_amount: Number(e.target.value) || 0 };
                    setWallets(next);
                  }}
                />
              </div>
              <div className="sm:col-span-4">
                <label className="text-[11px] text-text-muted">Bank / Net Due (negative if owed)</label>
                <Input
                  type="number"
                  value={w.bank_amount || ""}
                  disabled={w.node_code === "SAFE_TIJORI"}
                  placeholder="0"
                  onChange={(e) => {
                    const next = [...wallets];
                    next[idx] = { ...w, bank_amount: Number(e.target.value) || 0 };
                    setWallets(next);
                  }}
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Step 2: Existing Vendors / Karigars */}
      <Card>
        <CardHeader className="border-b border-border/80 pb-4">
          <CardTitle className="text-base">2. Opening Vendors, Clients or Karigars</CardTitle>
        </CardHeader>
        <CardContent className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <Input
              placeholder="Party Name"
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
            />
            <select
              value={partyType}
              onChange={(e) => setPartyType(e.target.value as typeof partyType)}
              className="h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm"
            >
              <option value="vendor">Vendor</option>
              <option value="karigar">Karigar</option>
              <option value="client">Client</option>
            </select>
            <Input
              type="number"
              placeholder="Pakka Balance ₹"
              value={partyPakka}
              onChange={(e) => setPartyPakka(e.target.value)}
            />
            <Input
              type="number"
              placeholder="Kaccha Balance ₹"
              value={partyKaccha}
              onChange={(e) => setPartyKaccha(e.target.value)}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (!partyName.trim()) return;
                setParties((prev) => [
                  ...prev,
                  {
                    name: partyName.trim(),
                    type: partyType,
                    phone: "",
                    pakka_amount: Number(partyPakka) || 0,
                    kaccha_amount: Number(partyKaccha) || 0,
                    company: "laxmi_wood_craft",
                  },
                ]);
                setPartyName("");
                setPartyPakka("");
                setPartyKaccha("");
              }}
              className="gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Row</span>
            </Button>
          </div>

          {parties.map((p, idx) => (
            <div
              key={`${p.name}-${idx}`}
              className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-surface-raised border border-border text-sm"
            >
              <span>
                {p.name} ({p.type}) · Pakka: ₹{p.pakka_amount} · Kaccha: ₹{p.kaccha_amount}
              </span>
              <button
                type="button"
                onClick={() => setParties((prev) => prev.filter((_, i) => i !== idx))}
                className="text-danger"
                aria-label="Remove party row"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Step 3: Existing Floating PDCs */}
      <Card>
        <CardHeader className="border-b border-border/80 pb-4">
          <CardTitle className="text-base">3. Existing Floating Post-Dated Cheques</CardTitle>
        </CardHeader>
        <CardContent className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
            <select
              value={pdcDir}
              onChange={(e) => setPdcDir(e.target.value as "outgoing" | "incoming")}
              className="h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm"
            >
              <option value="outgoing">Outgoing</option>
              <option value="incoming">Incoming</option>
            </select>
            <Input
              placeholder="Cheque #"
              value={pdcNum}
              onChange={(e) => setPdcNum(e.target.value)}
            />
            <Input
              type="date"
              value={pdcDate}
              onChange={(e) => setPdcDate(e.target.value)}
            />
            <Input
              type="number"
              min="1"
              step="1"
              placeholder="Amount ₹"
              value={pdcAmt}
              onChange={(e) => setPdcAmt(e.target.value)}
            />
            <Input
              placeholder="Party Name"
              value={pdcParty}
              onChange={(e) => setPdcParty(e.target.value)}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                const amt = Number(pdcAmt);
                if (!pdcNum.trim() || !pdcDate || !Number.isFinite(amt) || amt <= 0 || !pdcParty.trim()) {
                  return;
                }
                setPdcs((prev) => [
                  ...prev,
                  {
                    direction: pdcDir,
                    cheque_number: pdcNum.trim(),
                    cheque_date: pdcDate,
                    amount: amt,
                    company: "laxmi_wood_craft",
                    bank_code: "BANK_LWC",
                    party_name: pdcParty.trim(),
                    party_type: pdcDir === "outgoing" ? "vendor" : "client",
                  },
                ]);
                setPdcNum("");
                setPdcAmt("");
                setPdcParty("");
              }}
              className="gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add PDC</span>
            </Button>
          </div>

          {pdcs.map((c, idx) => (
            <div
              key={`${c.cheque_number}-${idx}`}
              className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-surface-raised border border-border text-sm"
            >
              <span>
                #{c.cheque_number} ({c.direction}) · {c.party_name} · Due {c.cheque_date} · ₹{c.amount}
              </span>
              <button
                type="button"
                onClick={() => setPdcs((prev) => prev.filter((_, i) => i !== idx))}
                className="text-danger"
                aria-label="Remove cheque row"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Button
        size="lg"
        onClick={handleSaveAll}
        disabled={seedMutation.isPending}
        className="w-full gap-2"
      >
        <CheckCircle2 className="w-4 h-4" />
        <span>Apply Opening Balances &amp; Open Treasury Hub</span>
      </Button>
    </div>
  );
}
