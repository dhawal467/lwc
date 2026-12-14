"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useCreateTreasuryParty, useTreasuryParties } from "@/hooks/useTreasury";
import { formatINR } from "@/lib/treasury/calculations";
import { COMPANY_LABELS, type TreasuryCompanyTag } from "@/lib/treasury/types";

type PartyTab = "client" | "vendor" | "karigar";

export default function PartyKhataDirectoryPage() {
  const { data, isLoading, isError, refetch } = useTreasuryParties();
  const createParty = useCreateTreasuryParty();

  const [activeTab, setActiveTab] = useState<PartyTab>("client");
  const [billFilter, setBillFilter] = useState<"all" | "pakka" | "kaccha">("all");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<PartyTab>("vendor");
  const [newPhone, setNewPhone] = useState("");
  const [newCompany, setNewCompany] =
    useState<TreasuryCompanyTag>("laxmi_wood_craft");

  const parties = useMemo(() => data?.parties ?? [], [data?.parties]);

  const totalReceivables = useMemo(
    () =>
      parties
        .filter((p) => p.type === "client")
        .reduce((sum, p) => sum + Math.max(0, Number(p.net_outstanding || 0)), 0),
    [parties]
  );

  const totalPayables = useMemo(
    () =>
      parties
        .filter((p) => p.type === "vendor")
        .reduce((sum, p) => sum + Math.max(0, Number(p.net_outstanding || 0)), 0),
    [parties]
  );

  const filtered = useMemo(() => {
    return parties.filter((p) => {
      if (p.type !== activeTab) return false;
      if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (billFilter === "pakka") return Number(p.pakka_outstanding || 0) !== 0;
      if (billFilter === "kaccha") {
        return Number(p.net_outstanding || 0) - Number(p.pakka_outstanding || 0) !== 0;
      }
      return true;
    });
  }, [parties, activeTab, search, billFilter]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    createParty.mutate(
      {
        name: newName.trim(),
        type: newType,
        phone_number: newPhone.trim() || undefined,
        default_company: newCompany,
      },
      {
        onSuccess: () => {
          setModalOpen(false);
          setNewName("");
          setNewPhone("");
          setActiveTab(newType);
        },
      }
    );
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-20 lg:pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
            Party Khata Ledgers
          </h1>
          <p className="text-sm text-text-secondary">
            Clients synced automatically from LWC orders alongside raw-material vendors and karigars.
          </p>
        </div>

        <Button
          onClick={() => {
            setNewType(activeTab);
            setModalOpen(true);
          }}
          className="gap-1.5 w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Vendor / Party</span>
        </Button>
      </div>

      {/* Summary Strip */}
      <div className="rounded-2xl border border-border/80 bg-surface/80 backdrop-blur-xl grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border/80">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-text-secondary">Total Client Receivables</p>
          <p className="text-[length:var(--text-kpi)] font-mono font-semibold text-success tabular-nums">
            {formatINR(totalReceivables)}
          </p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-text-secondary">Total Vendor Payables</p>
          <p className="text-[length:var(--text-kpi)] font-mono font-semibold text-danger tabular-nums">
            {formatINR(totalPayables)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Party category"
          className="inline-flex p-1 rounded-xl border border-border bg-surface/80 text-xs font-medium"
        >
          {(
            [
              { id: "client", label: "Clients" },
              { id: "vendor", label: "Vendors" },
              { id: "karigar", label: "Karigars" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
              className={cn(
                "px-4 min-h-[36px] rounded-lg transition-colors",
                activeTab === t.id
                  ? "bg-primary text-primary-text font-semibold"
                  : "text-text-secondary hover:text-text-primary"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search party name..."
              className="pl-9 text-base sm:text-sm"
            />
          </div>

          <select
            value={billFilter}
            onChange={(e) => setBillFilter(e.target.value as typeof billFilter)}
            className="h-10 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-text-primary"
          >
            <option value="all">All (Pakka + Kaccha)</option>
            <option value="pakka">Pakka Billed Due</option>
            <option value="kaccha">Kaccha Cash Due</option>
          </select>
        </div>
      </div>

      {/* Directory List */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-sm text-text-muted">Loading khata...</div>
          ) : isError ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-danger">Unable to load party accounts.</p>
              <Button variant="secondary" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-text-muted">
              No {activeTab} accounts found for this filter.
            </div>
          ) : (
            <div className="divide-y divide-border/80">
              {filtered.map((party) => {
                const net = Number(party.net_outstanding || 0);
                const pakka = Number(party.pakka_outstanding || 0);
                const kaccha = net - pakka;
                return (
                  <Link
                    key={party.node_id}
                    href={`/dashboard/treasury/khata/${party.node_id}`}
                    className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-surface-raised/60 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="text-sm font-semibold text-text-primary truncate">
                          {party.name}
                        </p>
                        {party.customer_id && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-primary-soft text-primary shrink-0">
                            LWC Client
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-text-muted truncate">
                        {COMPANY_LABELS[party.default_company]} · Pakka:{" "}
                        <span className="font-mono tabular-nums">{formatINR(pakka)}</span> · Kaccha:{" "}
                        <span className="font-mono tabular-nums">{formatINR(kaccha)}</span>
                        {party.floating_pdc_count > 0 && (
                          <> · {party.floating_pdc_count} PDC ({formatINR(party.floating_pdc_amount)})</>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="text-base font-mono font-semibold text-text-primary tabular-nums">
                          {formatINR(Math.abs(net))}
                        </p>
                        <p className="text-[11px] text-text-muted">
                          {party.type === "client"
                            ? net >= 0
                              ? "Receivable"
                              : "Advance credit"
                            : net >= 0
                            ? "Payable"
                            : "Advance paid"}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-text-muted" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Party Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Treasury Party Account</DialogTitle>
          </DialogHeader>
          <form id="create-party-form" onSubmit={handleCreate} className="px-6 py-3 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">Party Name *</label>
              <Input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Sharma Timber Supplier"
                className="text-base sm:text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">Category</label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as PartyTab)}
                  className="w-full h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm text-text-primary"
                >
                  <option value="vendor">Vendor</option>
                  <option value="karigar">Karigar</option>
                  <option value="client">Client</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">Default Company</label>
                <select
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value as TreasuryCompanyTag)}
                  className="w-full h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm text-text-primary"
                >
                  <option value="laxmi_wood_craft">Laxmi Wood Craft</option>
                  <option value="laxmi_industries">Laxmi Industries</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">Phone (Optional)</label>
              <Input
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="98XXXXXXXX"
                className="text-base sm:text-sm"
              />
            </div>
          </form>
          <DialogFooter className="px-6 pb-6">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="create-party-form" disabled={createParty.isPending}>
              Create Party
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
