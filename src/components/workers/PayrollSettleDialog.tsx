"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TreasuryAccountSelect } from "@/components/treasury/TreasuryAccountSelect";
import type { TreasuryCompanyTag } from "@/lib/treasury/types";
import { formatINR } from "@/lib/utils";

interface PayrollSettleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  monthTitle: string;
  workerCount: number;
  totalNetPayable: number;
  walletNodeId: string;
  onWalletChange: (id: string, inferredCompany?: TreasuryCompanyTag) => void;
  medium: "cash" | "bank_upi";
  onMediumChange: (medium: "cash" | "bank_upi") => void;
  company: TreasuryCompanyTag;
  onCompanyChange: (company: TreasuryCompanyTag) => void;
  isPending: boolean;
  onConfirm: () => void;
}

export function PayrollSettleDialog({
  open,
  onOpenChange,
  monthTitle,
  workerCount,
  totalNetPayable,
  walletNodeId,
  onWalletChange,
  medium,
  onMediumChange,
  company,
  onCompanyChange,
  isPending,
  onConfirm,
}: PayrollSettleDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md w-full">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle>Settle &amp; Freeze Payroll</DialogTitle>
              <DialogDescription className="mt-1">
                Freeze artisan wage settlement for <strong>{monthTitle}</strong>?
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="text-xs text-text-secondary bg-surface-raised p-3 rounded-lg space-y-1.5 border border-border">
          <p>
            • <strong>Immutable Snapshot:</strong> All {workerCount} artisan figures (total net
            payable: <strong>{formatINR(totalNetPayable)}</strong>) will be permanently saved.
          </p>
          <p>
            • <strong>Audit Integrity:</strong> Future edits to past attendance or advances will not
            mutate this month&apos;s settlement.
          </p>
        </div>

        <div className="px-6 py-2">
          <TreasuryAccountSelect
            id="payroll-wallet-select"
            label="Deduct Net Payout From Treasury Account (Optional)"
            emptyOptionLabel="Record Payroll Snapshot Only"
            walletNodeId={walletNodeId}
            onWalletChange={onWalletChange}
            medium={medium}
            onMediumChange={onMediumChange}
            company={company}
            onCompanyChange={onCompanyChange}
          />
        </div>

        <DialogFooter className="flex sm:flex-row gap-2 justify-end mt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
          >
            {isPending ? "Freezing..." : "Confirm & Settle Month"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
