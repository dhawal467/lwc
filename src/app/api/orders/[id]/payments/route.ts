import { NextResponse } from "next/server";
import { logOrderEvent } from "@/lib/events";
import { voidTreasuryTxGroup, bridgeOrderPaymentToTreasury } from "@/lib/treasury/bridge";
import { isUuid } from "@/lib/treasury/validators";
import { getTodayIST } from "@/lib/date";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

async function getPaymentSummary(
  supabase: Extract<Awaited<ReturnType<typeof requireWorkshopAuth>>, { ok: true }>["supabase"],
  orderId: string
) {
  const [{ data: order }, { data: payments }] = await Promise.all([
    supabase.from("orders").select("quoted_amount").eq("id", orderId).single(),
    supabase.from("payment_ledger").select("amount").eq("order_id", orderId),
  ]);

  const quotedAmount = order?.quoted_amount || 0;
  const totalPaid = payments?.reduce((sum, p) => sum + Number(p.amount), 0) || 0;
  const balanceDue = quotedAmount - totalPaid;

  return {
    quoted_amount: quotedAmount,
    total_paid: totalPaid,
    balance_due: balanceDue,
  };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  const { data: payments, error } = await auth.supabase
    .from("payment_ledger")
    .select("*")
    .eq("order_id", id)
    .order("payment_date", { ascending: true });

  if (error) return internalErrorResponse("Payments GET", error);

  const summary = await getPaymentSummary(auth.supabase, id);

  return NextResponse.json({
    payments,
    summary,
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await params;

  try {
    const body = await request.json();
    const {
      amount,
      payment_type,
      payment_date,
      notes,
      wallet_node_id,
      medium,
      company,
      bill_type,
    } = body;

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return NextResponse.json({ error: "Amount must be greater than 0" }, { status: 400 });
    }

    if (!['advance', 'partial', 'final'].includes(payment_type)) {
      return NextResponse.json({ error: "Invalid payment type" }, { status: 400 });
    }

    const { data: orderMeta, error: orderErr } = await supabase
      .from("orders")
      .select("order_number, customer_id, status, deleted_at")
      .eq("id", id)
      .single();

    if (orderErr || !orderMeta || orderMeta.deleted_at) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (orderMeta.status === "cancelled") {
      return NextResponse.json(
        { error: "Cannot record payment on a cancelled order" },
        { status: 400 }
      );
    }

    const effectiveDate = payment_date || getTodayIST();
    let treasuryTxGroupId: string | null = null;

    if (isUuid(wallet_node_id)) {
      const { data: walletNode } = await supabase
        .from("fm_nodes")
        .select("id, type")
        .eq("id", wallet_node_id)
        .eq("is_active", true)
        .maybeSingle();

      if (
        !walletNode ||
        !["person_wallet", "office_safe", "company_bank"].includes(walletNode.type)
      ) {
        return NextResponse.json(
          { error: "Invalid receiving Treasury wallet or bank account" },
          { status: 400 }
        );
      }

      if (orderMeta.customer_id) {
        treasuryTxGroupId = await bridgeOrderPaymentToTreasury({
          supabase,
          userId: user.id,
          orderNumber: orderMeta.order_number || id.slice(0, 8),
          customerId: orderMeta.customer_id,
          amount: numAmount,
          paymentType: payment_type,
          paymentDate: effectiveDate,
          walletNodeId: wallet_node_id,
          medium: medium === "bank_upi" || medium === "cheque" ? medium : "cash",
          company: company === "laxmi_industries" ? "laxmi_industries" : "laxmi_wood_craft",
          billType: bill_type === "pakka_billed" ? "pakka_billed" : "kaccha_cash",
          notes: notes || null,
        });
      }
    }

    const { data: newPayment, error: insertError } = await supabase
      .from("payment_ledger")
      .insert([{
        order_id: id,
        amount: numAmount,
        payment_type,
        payment_date: effectiveDate,
        notes: notes || null,
        recorded_by: user.id,
        treasury_tx_group_id: treasuryTxGroupId,
      }])
      .select()
      .single();

    if (insertError) {
      await voidTreasuryTxGroup(supabase, treasuryTxGroupId, user.id).catch(() => {});
      return internalErrorResponse("Payments POST", insertError);
    }

    const summary = await getPaymentSummary(supabase, id);

    // Fire event — non-blocking
    try {
      const { data: profile } = await supabase
        .from("users").select("full_name").eq("id", user.id).single();
      await logOrderEvent({
        orderId: id,
        actorId: user.id,
        eventType: "payment",
        payload: { amount: numAmount, payment_type, recorded_by_name: profile?.full_name || "Unknown" },
      });
    } catch { /* ignore event logging errors */ }

    return NextResponse.json({
      payment: newPayment,
      summary,
    }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to record payment";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
