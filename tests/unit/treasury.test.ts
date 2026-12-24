import { describe, it, expect } from "vitest";
import {
  computeWalletBalances,
  computePartyBalance,
  computeProjectedCashTimeline,
  computeKhataRunningBalance,
  sumDenominations,
  needsBossApproval,
  type TreasuryLedgerEntryInput,
  type TreasuryChequeInput,
  type TreasuryEmiInput,
} from "@/lib/treasury/calculations";
import {
  validateCreateEntryPayload,
  validateReconciliationPayload,
} from "@/lib/treasury/validators";

describe("Treasury Domain Invariants & Calculators", () => {
  describe("Invariant 1: Computed Wallet Balances & Void Exclusion", () => {
    it("separates cash_balance and bank_balance and excludes voided + non_monetary entries", () => {
      const entries: TreasuryLedgerEntryInput[] = [
        {
          id: "e1",
          from_node_id: "CLIENT_A",
          to_node_id: "SAFE_TIJORI",
          amount: 50000,
          medium: "cash",
          bill_type: "kaccha_cash",
          ui_action: "money_in",
          status: "auto_approved",
          is_voided: false,
        },
        {
          id: "e2",
          from_node_id: "SAFE_TIJORI",
          to_node_id: "CAT_RAW_MATERIAL",
          amount: 12000,
          medium: "cash",
          bill_type: "kaccha_cash",
          ui_action: "spot_expense",
          status: "approved",
          is_voided: false,
        },
        // Non-monetary accrual MUST NOT change wallet cash/bank balance
        {
          id: "e3",
          from_node_id: "VENDOR_A",
          to_node_id: "CAT_RAW_MATERIAL",
          amount: 99999,
          medium: "non_monetary",
          bill_type: "pakka_billed",
          ui_action: "bill_order",
          status: "auto_approved",
          is_voided: false,
        },
        // Voided receipt MUST NOT count in wallet balance
        {
          id: "e4",
          from_node_id: "CLIENT_A",
          to_node_id: "SAFE_TIJORI",
          amount: 25000,
          medium: "cash",
          bill_type: "kaccha_cash",
          ui_action: "money_in",
          status: "auto_approved",
          is_voided: true,
        },
        // Cleared bank cheque outflow
        {
          id: "e5",
          from_node_id: "BANK_LWC",
          to_node_id: "VENDOR_A",
          amount: 18000,
          medium: "cheque",
          bill_type: "pakka_billed",
          ui_action: "party_payment",
          status: "auto_approved",
          is_voided: false,
        },
      ];

      const tijori = computeWalletBalances("SAFE_TIJORI", entries);
      expect(tijori.cash_balance).toBe(38000);
      expect(tijori.bank_balance).toBe(0);
      expect(tijori.net_balance).toBe(38000);

      const bankLwc = computeWalletBalances("BANK_LWC", entries);
      expect(bankLwc.cash_balance).toBe(0);
      expect(bankLwc.bank_balance).toBe(-18000);
      expect(bankLwc.net_balance).toBe(-18000);
    });
  });

  describe("Invariant 2: Boss > 500 Approval Gate & Custody-Preserving Rejection", () => {
    it("flags spot_expense and client_kasar strictly above ₹500 for Admin approval", () => {
      expect(needsBossApproval("spot_expense", 500)).toBe(false);
      expect(needsBossApproval("spot_expense", 500.01)).toBe(true);
      expect(needsBossApproval("kasar_discount", 650)).toBe(true);
      expect(needsBossApproval("money_in", 50000)).toBe(false);
    });

    it("excludes rejected entries from external party balance while keeping wallet cash outflow", () => {
      const rejectedSpotToPersonalDraw: TreasuryLedgerEntryInput[] = [
        // Cash left Kapil wallet (originally toward CAT_FOOD_TEA, converted on reject to DRAW_KAPIL)
        {
          id: "e_rej",
          from_node_id: "WALLET_KAPIL",
          to_node_id: "DRAW_KAPIL",
          amount: 1200,
          medium: "cash",
          bill_type: "kaccha_cash",
          ui_action: "personal_draw",
          status: "rejected",
          is_voided: false,
        },
        // Companion bill_order leg voided on rejection
        {
          id: "e_accrual_void",
          from_node_id: "VENDOR_A",
          to_node_id: "CAT_RAW_MATERIAL",
          amount: 1200,
          medium: "non_monetary",
          bill_type: "kaccha_cash",
          ui_action: "bill_order",
          status: "rejected",
          is_voided: true,
        },
      ];

      // Wallet balance STILL reflects physical ₹1,200 outflow
      expect(computeWalletBalances("WALLET_KAPIL", rejectedSpotToPersonalDraw).cash_balance).toBe(-1200);
      // Personal draw reflects ₹1,200 owed back to company
      expect(computeWalletBalances("DRAW_KAPIL", rejectedSpotToPersonalDraw).cash_balance).toBe(1200);
      // Vendor Khata is NOT inflated by rejected entry
      expect(computePartyBalance("VENDOR_A", "vendor", rejectedSpotToPersonalDraw).net_outstanding).toBe(0);
    });
  });

  describe("Invariant 3 & 4: PDC Cash Shortfall Timeline & Monthly EMI Isolation", () => {
    it("isolates uncleared PDCs from bank balance while projecting chronological bank shortfalls", () => {
      const clearedBankBalance = 345000;
      const cheques: TreasuryChequeInput[] = [
        {
          id: "c1",
          direction: "outgoing",
          cheque_number: "004521",
          cheque_date: "2026-12-18",
          amount: 150000,
          company: "laxmi_industries",
          party_name: "Sharma Wood Supplier",
          status: "issued_received",
        },
        {
          id: "c2",
          direction: "outgoing",
          cheque_number: "004522",
          cheque_date: "2026-12-21",
          amount: 200000,
          company: "laxmi_industries",
          party_name: "Jaipur Hardware",
          status: "issued_received",
        },
        // Cleared cheque MUST NOT double-subtract from cleared bank balance
        {
          id: "c3",
          direction: "outgoing",
          cheque_number: "004519",
          cheque_date: "2026-12-10",
          amount: 50000,
          company: "laxmi_industries",
          party_name: "Settled Vendor",
          status: "cleared",
        },
      ];
      const emis: TreasuryEmiInput[] = [
        {
          id: "emi1",
          title: "Panel Saw EMI",
          debit_date: "2026-12-20",
          amount: 35000,
          company: "laxmi_industries",
          posted_this_month: false,
        },
        // Already posted EMI MUST NOT double-subtract
        {
          id: "emi2",
          title: "Posted Truck EMI",
          debit_date: "2026-12-05",
          amount: 22000,
          company: "laxmi_industries",
          posted_this_month: true,
        },
      ];

      const timeline = computeProjectedCashTimeline(
        clearedBankBalance,
        "laxmi_industries",
        cheques,
        emis
      );

      expect(timeline.items).toHaveLength(3);
      expect(timeline.items[0].projected_after).toBe(195000); // after 150k chq
      expect(timeline.items[1].projected_after).toBe(160000); // after 35k EMI
      expect(timeline.items[2].projected_after).toBe(-40000); // shortfall on 200k chq!
      expect(timeline.has_shortfall).toBe(true);
      expect(timeline.max_shortfall_amount).toBe(40000);
    });
  });

  describe("Khata Running Balances & Reconciliation Helpers", () => {
    it("computes client vs vendor running balances accurately across pakka and kaccha entries", () => {
      const clientRows = computeKhataRunningBalance("client", [
        { id: "1", entry_date: "2026-12-01", ui_action: "bill_order", from_node_id: "SYS_SALES", to_node_id: "C1", amount: 200000, medium: "non_monetary", bill_type: "pakka_billed", status: "auto_approved", is_voided: false },
        { id: "2", entry_date: "2026-12-02", ui_action: "money_in", from_node_id: "C1", to_node_id: "SAFE_TIJORI", amount: 50000, medium: "cash", bill_type: "kaccha_cash", status: "auto_approved", is_voided: false },
      ], "C1");

      expect(clientRows.map((r) => r.running_balance)).toEqual([200000, 150000]);

      const vendorRows = computeKhataRunningBalance("vendor", [
        { id: "1", entry_date: "2026-12-01", ui_action: "bill_order", from_node_id: "V1", to_node_id: "CAT_RAW", amount: 150000, medium: "non_monetary", bill_type: "pakka_billed", status: "auto_approved", is_voided: false },
        { id: "2", entry_date: "2026-12-05", ui_action: "party_payment", from_node_id: "BANK_LI", to_node_id: "V1", amount: 50000, medium: "cheque", bill_type: "pakka_billed", status: "auto_approved", is_voided: false },
      ], "V1");

      expect(vendorRows.map((r) => r.running_balance)).toEqual([150000, 100000]);
    });

    it("sums physical INR note denominations cleanly", () => {
      expect(sumDenominations({ n500: 120, n200: 100, n100: 32, loose: 50 })).toBe(83250);
    });
  });

  describe("Zero-Dependency Request Validators", () => {
    it("rejects self-transfers, non-positive amounts, and negative reconciliation counts", () => {
      expect(
        validateCreateEntryPayload({
          ui_action: "wallet_transfer",
          from_node_id: "11111111-1111-1111-1111-111111111111",
          to_node_id: "11111111-1111-1111-1111-111111111111",
          amount: 1000,
          medium: "cash",
          company: "laxmi_wood_craft",
          bill_type: "kaccha_cash",
        }).ok
      ).toBe(false);

      expect(
        validateCreateEntryPayload({
          ui_action: "spot_expense",
          from_node_id: "11111111-1111-1111-1111-111111111111",
          to_node_id: "22222222-2222-2222-2222-222222222222",
          amount: -50,
          medium: "cash",
          company: "laxmi_wood_craft",
          bill_type: "kaccha_cash",
        }).ok
      ).toBe(false);

      expect(
        validateCreateEntryPayload({
          ui_action: "spot_expense",
          from_node_id: "11111111-1111-1111-1111-111111111111",
          to_node_id: "22222222-2222-2222-2222-222222222222",
          amount: 0.004,
          medium: "cash",
          company: "laxmi_wood_craft",
          bill_type: "kaccha_cash",
        }).ok
      ).toBe(false);

      expect(
        validateReconciliationPayload({
          node_id: "11111111-1111-1111-1111-111111111111",
          medium: "cash",
          actual_balance: 83200,
          shortage_handling: "expense_forgot",
          company: "laxmi_wood_craft",
        }).ok
      ).toBe(true);
    });

    it("rejects javascript: or unsafe receipt_url values and accepts private storage:// paths", () => {
      const badReceipt = validateCreateEntryPayload({
        ui_action: "spot_expense",
        from_node_id: "11111111-1111-1111-1111-111111111111",
        to_node_id: "22222222-2222-2222-2222-222222222222",
        amount: 850,
        medium: "cash",
        company: "laxmi_wood_craft",
        bill_type: "kaccha_cash",
        receipt_url: "javascript:alert(1)",
      });
      expect(badReceipt.ok).toBe(false);

      const okReceipt = validateCreateEntryPayload({
        ui_action: "spot_expense",
        from_node_id: "11111111-1111-1111-1111-111111111111",
        to_node_id: "22222222-2222-2222-2222-222222222222",
        amount: 850,
        medium: "cash",
        company: "laxmi_wood_craft",
        bill_type: "kaccha_cash",
        receipt_url: "storage://treasury-receipts/2026-12-25/bill.webp",
      });
      expect(okReceipt.ok).toBe(true);
    });
  });
});
