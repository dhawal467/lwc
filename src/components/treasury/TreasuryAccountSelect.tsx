"use client";

import React, { useEffect, useRef } from "react";
import { Label } from "@/components/ui/label";
import { useTreasuryOverview } from "@/hooks/useTreasury";
import type { TreasuryBillingType, TreasuryCompanyTag } from "@/lib/treasury/types";

interface TreasuryAccountSelectProps {
  id: string;
  label: string;
  emptyOptionLabel: string;
  walletNodeId: string;
  onWalletChange: (nodeId: string, inferredCompany?: TreasuryCompanyTag) => void;
  medium: "cash" | "bank_upi";
  onMediumChange: (medium: "cash" | "bank_upi") => void;
  company?: TreasuryCompanyTag;
  onCompanyChange?: (company: TreasuryCompanyTag) => void;
  billType?: TreasuryBillingType;
  onBillTypeChange?: (billType: TreasuryBillingType) => void;
  compact?: boolean;
  defaultWalletCode?: string;
}

export function TreasuryAccountSelect({
  id,
  label,
  emptyOptionLabel,
  walletNodeId,
  onWalletChange,
  medium,
  onMediumChange,
  company,
  onCompanyChange,
  billType,
  onBillTypeChange,
  compact = false,
  defaultWalletCode,
}: TreasuryAccountSelectProps) {
  const { data: treasuryOverview } = useTreasuryOverview();
  const accounts = (treasuryOverview?.wallets ?? []).filter(
    (w) => w.type === "person_wallet" || w.type === "office_safe" || w.type === "company_bank"
  );
  const appliedDefaultRef = useRef(false);

  useEffect(() => {
    if (!defaultWalletCode || appliedDefaultRef.current || walletNodeId) return;
    const match = accounts.find((w) => w.code === defaultWalletCode);
    if (match) {
      appliedDefaultRef.current = true;
      onWalletChange(match.node_id, match.default_company);
      if (match.type === "office_safe") onMediumChange("cash");
      else if (match.type === "company_bank") onMediumChange("bank_upi");
    }
  }, [accounts, defaultWalletCode, walletNodeId, onWalletChange, onMediumChange]);

  const selectedWallet = accounts.find((w) => w.node_id === walletNodeId);
  const lockedMedium =
    selectedWallet?.type === "office_safe"
      ? "cash"
      : selectedWallet?.type === "company_bank"
      ? "bank_upi"
      : null;

  const selectClass = compact
    ? "w-full h-8 rounded-md border border-border bg-surface px-2 text-xs text-text-primary mt-0.5"
    : "w-full h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm text-text-primary";

  const subSelectClass = compact
    ? "w-full h-8 rounded-md border border-border bg-surface px-2 text-xs text-text-primary"
    : "h-9 rounded-lg border border-border bg-surface-raised px-2 text-xs text-text-primary";

  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <Label htmlFor={id} className={compact ? "text-xs" : undefined}>
          {label}
        </Label>
        <select
          id={id}
          value={walletNodeId}
          onChange={(e) => {
            const nextId = e.target.value;
            const found = accounts.find((w) => w.node_id === nextId);
            onWalletChange(nextId, found?.default_company);
            if (found?.type === "office_safe") onMediumChange("cash");
            else if (found?.type === "company_bank") onMediumChange("bank_upi");
          }}
          className={selectClass}
        >
          <option value="">{emptyOptionLabel}</option>
          {accounts.map((acc) => (
            <option key={acc.node_id} value={acc.node_id}>
              {acc.name}
            </option>
          ))}
        </select>
      </div>

      {walletNodeId && (
        <div
          className={
            onCompanyChange && onBillTypeChange ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-2"
          }
        >
          <select
            aria-label="Payment medium"
            value={lockedMedium ?? medium}
            disabled={Boolean(lockedMedium)}
            onChange={(e) => onMediumChange(e.target.value as "cash" | "bank_upi")}
            className={`${subSelectClass} disabled:opacity-65`}
          >
            <option value="cash">Cash</option>
            <option value="bank_upi">Bank / UPI</option>
          </select>

          {onCompanyChange && company && (
            <select
              aria-label="Entity"
              value={company}
              onChange={(e) => onCompanyChange(e.target.value as TreasuryCompanyTag)}
              className={subSelectClass}
            >
              <option value="laxmi_wood_craft">LWC</option>
              <option value="laxmi_industries">Laxmi Ind.</option>
            </select>
          )}

          {onBillTypeChange && billType && (
            <select
              aria-label="Billing type"
              value={billType}
              onChange={(e) => onBillTypeChange(e.target.value as TreasuryBillingType)}
              className={subSelectClass}
            >
              <option value="kaccha_cash">Kaccha</option>
              <option value="pakka_billed">Pakka</option>
            </select>
          )}
        </div>
      )}
    </div>
  );
}
