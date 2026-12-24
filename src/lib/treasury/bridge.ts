import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/lib/supabase/service";
import type {
  TreasuryBillingType,
  TreasuryCompanyTag,
  TreasuryPaymentMedium,
} from "./types";

interface BridgeClientParams {
  supabase: SupabaseClient;
  userId: string;
  orderNumber: string;
  customerId: string;
  amount: number;
  paymentType: string;
  paymentDate: string;
  walletNodeId: string;
  medium?: TreasuryPaymentMedium;
  company?: TreasuryCompanyTag;
  billType?: TreasuryBillingType;
  notes?: string | null;
}

/**
 * Posts a linked Client -> Wallet receipt entry into fm_ledger_entries when an LWC
 * order payment specifies a destination wallet/bank account.
 */
export async function bridgeOrderPaymentToTreasury({
  supabase,
  userId,
  orderNumber,
  customerId,
  amount,
  paymentType,
  paymentDate,
  walletNodeId,
  medium = "cash",
  company = "laxmi_wood_craft",
  billType = "kaccha_cash",
  notes,
}: BridgeClientParams): Promise<string | null> {
  // Resolve synced fm_nodes row for the LWC customer (create on demand if pre-rollout)
  let { data: clientNode } = await supabase
    .from("fm_nodes")
    .select("id")
    .eq("customer_id", customerId)
    .maybeSingle();

  if (!clientNode?.id) {
    const { data: customer, error: customerErr } = await supabase
      .from("customers")
      .select("name, phone")
      .eq("id", customerId)
      .single();

    if (customerErr || !customer) return null;

    const { error: upsertErr } = await supabase
      .from("fm_nodes")
      .upsert(
        {
          name: customer.name,
          type: "client",
          customer_id: customerId,
          phone_number: customer.phone || null,
          default_company: "laxmi_wood_craft",
        },
        { onConflict: "customer_id", ignoreDuplicates: true }
      );

    if (upsertErr) {
      throw new Error(`Treasury customer sync failed: ${upsertErr.message}`);
    }

    const { data: syncedNode, error: lookupErr } = await supabase
      .from("fm_nodes")
      .select("id")
      .eq("customer_id", customerId)
      .single();

    if (lookupErr) {
      throw new Error(`Treasury customer lookup failed: ${lookupErr.message}`);
    }
    clientNode = syncedNode;
  }

  if (!clientNode?.id || clientNode.id === walletNodeId) return null;

  const txGroupId = crypto.randomUUID();
  const desc = `Order #${orderNumber} (${paymentType})${notes ? ` - ${notes}` : ""}`;

  const { error } = await supabase.from("fm_ledger_entries").insert({
    tx_group_id: txGroupId,
    entry_date: paymentDate,
    ui_action: "money_in",
    from_node_id: clientNode.id,
    to_node_id: walletNodeId,
    amount,
    medium,
    company,
    bill_type: billType,
    description: desc,
    logged_by: userId,
    status: "auto_approved",
  });

  if (error) {
    throw new Error(`Treasury bridge failed: ${error.message}`);
  }

  return txGroupId;
}

/**
 * Voids linked double-entry treasury rows when an LWC payment_ledger row is deleted.
 */
export async function voidTreasuryTxGroup(
  _supabase: SupabaseClient,
  txGroupId: string | null | undefined,
  actorId?: string
): Promise<void> {
  if (!txGroupId) return;
  const serviceSupabase = createServiceRoleClient(actorId);
  const { error } = await serviceSupabase
    .from("fm_ledger_entries")
    .update({ is_voided: true })
    .eq("tx_group_id", txGroupId);

  if (error) {
    throw new Error(`Failed to void linked treasury entry: ${error.message}`);
  }
}

interface BridgeWorkerParams {
  supabase: SupabaseClient;
  userId: string;
  workerName: string;
  kind: "advance" | "payroll";
  entryDate: string;
  amount: number;
  walletNodeId: string;
  medium?: TreasuryPaymentMedium;
  company?: TreasuryCompanyTag;
  notes?: string | null;
}

/**
 * Deducts worker advances or monthly payroll payouts from Tijori, a personal account,
 * or a company current bank into CAT_KARIGAR_LABOR.
 */
export async function bridgeWorkerDisbursementToTreasury({
  supabase,
  userId,
  workerName,
  kind,
  entryDate,
  amount,
  walletNodeId,
  medium = "cash",
  company = "laxmi_wood_craft",
  notes,
}: BridgeWorkerParams): Promise<string | null> {
  if (amount <= 0) return null;

  const { data: karigarCat } = await supabase
    .from("fm_nodes")
    .select("id")
    .eq("code", "CAT_KARIGAR_LABOR")
    .single();

  if (!karigarCat?.id || karigarCat.id === walletNodeId) return null;

  const txGroupId = crypto.randomUUID();
  const label =
    kind === "advance"
      ? `Worker Advance: ${workerName}`
      : `Monthly Payroll Settlement (${workerName})`;

  const { error } = await supabase.from("fm_ledger_entries").insert({
    tx_group_id: txGroupId,
    entry_date: entryDate,
    ui_action: "spot_expense",
    from_node_id: walletNodeId,
    to_node_id: karigarCat.id,
    amount,
    medium,
    company,
    bill_type: medium === "cash" ? "kaccha_cash" : "pakka_billed",
    description: notes ? `${label} - ${notes}` : label,
    logged_by: userId,
    status: "auto_approved",
  });

  if (error) {
    throw new Error(`Worker treasury bridge failed: ${error.message}`);
  }

  return txGroupId;
}
