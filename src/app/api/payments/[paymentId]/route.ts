import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { voidTreasuryTxGroup } from "@/lib/treasury/bridge";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ paymentId: string }> }
) {
  const auth = await requireTreasuryAuth(true);
  if (!auth.ok) return auth.response;
  const { paymentId } = await params;

  const { data: deletedPayment, error } = await auth.supabase
    .from("payment_ledger")
    .delete()
    .eq("id", paymentId)
    .select("id, treasury_tx_group_id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!deletedPayment) {
    return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
  }

  if (deletedPayment.treasury_tx_group_id) {
    await voidTreasuryTxGroup(auth.supabase, deletedPayment.treasury_tx_group_id).catch(() => {});
  }

  return NextResponse.json({ success: true });
}
