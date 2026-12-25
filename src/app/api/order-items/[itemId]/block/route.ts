import { NextResponse } from "next/server";
import { logOrderEvent } from "@/lib/events";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";

export async function PATCH(request: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { itemId } = await params;

  const body = await request.json();
  const { reason, note } = body;

  if (!reason) return NextResponse.json({ error: "Reason is required" }, { status: 400 });

  const validReasons = ['material_pending','customer_approval','worker_unavailable','payment_pending','machine_issue','other'];
  if (!validReasons.includes(reason)) return NextResponse.json({ error: "Invalid reason" }, { status: 400 });

  const { data: item, error: itemErr } = await supabase
    .from("order_items")
    .select("order_id, name, blocked, status, deleted_at")
    .eq("id", itemId)
    .single();
  if (itemErr || !item || item.deleted_at) return NextResponse.json({ error: "Item not found" }, { status: 404 });
  if (["completed", "cancelled", "dispatched"].includes(item.status)) {
    return NextResponse.json({ error: `Cannot block item in ${item.status} status` }, { status: 400 });
  }
  if (item.blocked) return NextResponse.json({ error: "Item is already blocked" }, { status: 400 });

  const { data: updated, error } = await supabase
    .from("order_items")
    .update({
      blocked: true,
      blocked_reason: reason,
      blocked_at: new Date().toISOString(),
      blocked_by: user.id,
      blocked_note: note || null,
    })
    .eq("id", itemId)
    .eq("blocked", false)
    .select("id")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!updated) return NextResponse.json({ error: "Item was already blocked" }, { status: 409 });

  await logOrderEvent({ orderId: item.order_id, orderItemId: itemId, actorId: user.id,
    eventType: 'blocked', payload: { item_name: item.name, reason, note } });

  return NextResponse.json({ success: true });
}
