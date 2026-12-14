import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import {
  isUuid,
  isValidLedgerTransition,
  validateCreateEntryPayload,
} from "@/lib/treasury/validators";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 30));

  const { data, error } = await auth.supabase
    .from("fm_ledger_entries")
    .select(
      "id, tx_group_id, entry_date, created_at, ui_action, amount, medium, company, bill_type, description, status, is_voided, from_node:fm_nodes!fm_ledger_entries_from_node_id_fkey(id, name, type), to_node:fm_nodes!fm_ledger_entries_to_node_id_fkey(id, name, type)"
    )
    .eq("is_voided", false)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ entries: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body = (await request.json()) as Record<string, unknown>;

    // Handle bill / accrual / kasar shorthand mode if action_kind is specified
    if (typeof body.action_kind === "string") {
      const amount = Number(body.amount);
      if (!isUuid(body.party_node_id) || !Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json(
          { error: "Valid party ID and positive amount required" },
          { status: 400 }
        );
      }

      const { data: entryId, error } = await supabase.rpc("fm_rpc_log_bill_or_kasar", {
        p_action_kind: body.action_kind,
        p_party_node_id: body.party_node_id,
        p_category_node_id: isUuid(body.category_node_id) ? body.category_node_id : null,
        p_amount: amount,
        p_company: body.company || "laxmi_wood_craft",
        p_bill_type: body.bill_type || "kaccha_cash",
        p_description: typeof body.description === "string" ? body.description.trim() || null : null,
        p_receipt_url: typeof body.receipt_url === "string" ? body.receipt_url.trim() || null : null,
        p_logged_by: user.id,
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ success: true, id: entryId }, { status: 201 });
    }

    const parsed = validateCreateEntryPayload(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const v = parsed.value;
    const vendorNodeId = isUuid(body.vendor_node_id) ? body.vendor_node_id : null;
    const rawKasar = body.kasar_amount;
    const kasarAmount =
      rawKasar === undefined || rawKasar === null || rawKasar === ""
        ? 0
        : Number(rawKasar);
    if (!Number.isFinite(kasarAmount) || kasarAmount < 0 || kasarAmount > 100_000_000) {
      return NextResponse.json(
        { error: "Invalid Kasar discount amount" },
        { status: 400 }
      );
    }

    // Spot expenses route through atomic RPC (auto-splits vendor accrual leg + > 500 Boss gate)
    if (v.ui_action === "spot_expense") {
      const { data: entryId, error } = await supabase.rpc("fm_rpc_log_spot_expense", {
        p_wallet_node_id: v.from_node_id,
        p_category_node_id: v.to_node_id,
        p_vendor_node_id: vendorNodeId,
        p_amount: v.amount,
        p_medium: v.medium,
        p_company: v.company,
        p_bill_type: v.bill_type,
        p_description: v.description ?? null,
        p_receipt_url: v.receipt_url ?? null,
        p_logged_by: user.id,
        p_on_behalf_of_node_id: v.on_behalf_of_node_id ?? null,
        p_entry_date: v.entry_date ?? new Date().toISOString().split("T")[0],
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ success: true, id: entryId }, { status: 201 });
    }

    if (
      v.ui_action === "kasar_discount" ||
      v.ui_action === "bill_order" ||
      v.ui_action === "reconciliation_adj"
    ) {
      return NextResponse.json(
        {
          error: `${v.ui_action} entries must use action_kind or the reconciliation endpoint`,
        },
        { status: 400 }
      );
    }

    if (v.medium === "non_monetary") {
      return NextResponse.json(
        { error: "Direct ledger transfers require cash or bank_upi medium" },
        { status: 400 }
      );
    }

    const { data: nodes, error: nodesErr } = await supabase
      .from("fm_nodes")
      .select("id, type")
      .in("id", [v.from_node_id, v.to_node_id])
      .eq("is_active", true);

    if (nodesErr || !nodes || nodes.length !== 2) {
      return NextResponse.json(
        { error: "Active source and destination accounts are required" },
        { status: 400 }
      );
    }

    const fromNode = nodes.find((n) => n.id === v.from_node_id);
    const toNode = nodes.find((n) => n.id === v.to_node_id);
    if (
      !fromNode ||
      !toNode ||
      !isValidLedgerTransition(v.ui_action, fromNode.type, toNode.type)
    ) {
      return NextResponse.json(
        {
          error: `Account type mismatch for ${v.ui_action}: cannot post from ${fromNode?.type} to ${toNode?.type}`,
        },
        { status: 400 }
      );
    }

    const txGroupId = crypto.randomUUID();
    const entryDate = v.entry_date ?? new Date().toISOString().split("T")[0];

    const { data: inserted, error } = await supabase
      .from("fm_ledger_entries")
      .insert({
        tx_group_id: txGroupId,
        entry_date: entryDate,
        ui_action: v.ui_action,
        from_node_id: v.from_node_id,
        to_node_id: v.to_node_id,
        amount: v.amount,
        medium: v.medium,
        company: v.company,
        bill_type: v.bill_type,
        description: v.description ?? null,
        receipt_url: v.receipt_url ?? null,
        logged_by: user.id,
        on_behalf_of_node_id: v.on_behalf_of_node_id ?? null,
        status: "auto_approved",
      })
      .select("id")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // Optional inline Kasar discount when settling party_payment or money_in
    const roundedKasar = Math.round(kasarAmount * 100) / 100;
    if (roundedKasar > 0 && (v.ui_action === "money_in" || v.ui_action === "party_payment")) {
      const partyNodeId = v.ui_action === "money_in" ? v.from_node_id : v.to_node_id;
      const actionKind = v.ui_action === "money_in" ? "client_kasar" : "vendor_kasar";
      const { error: kasarError } = await supabase.rpc("fm_rpc_log_bill_or_kasar", {
        p_action_kind: actionKind,
        p_party_node_id: partyNodeId,
        p_category_node_id: null,
        p_amount: roundedKasar,
        p_company: v.company,
        p_bill_type: v.bill_type,
        p_description: v.description ? `Kasar discount (${v.description})` : "Settlement Kasar discount",
        p_receipt_url: null,
        p_logged_by: user.id,
        p_entry_date: entryDate,
      });

      if (kasarError) {
        if (inserted?.id) {
          await supabase
            .from("fm_ledger_entries")
            .update({ is_voided: true })
            .eq("id", inserted.id);
        }
        return NextResponse.json(
          { error: `Failed to log settlement Kasar: ${kasarError.message}` },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ success: true, id: inserted?.id, tx_group_id: txGroupId }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to log treasury entry";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
