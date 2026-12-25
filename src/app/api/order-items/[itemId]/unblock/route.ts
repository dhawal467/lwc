import { NextResponse } from "next/server";
import { logOrderEvent } from "@/lib/events";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";

export async function PATCH(_request: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { itemId } = await params;

  const { data: item, error: itemErr } = await supabase
    .from("order_items").select("order_id, name, blocked, blocked_at, deleted_at").eq("id", itemId).single();
  if (itemErr || !item || item.deleted_at) return NextResponse.json({ error: "Item not found" }, { status: 404 });
  if (!item.blocked) return NextResponse.json({ error: "Item is not blocked" }, { status: 400 });

  const blockedHours = item.blocked_at
    ? Math.round((Date.now() - new Date(item.blocked_at).getTime()) / (1000 * 60 * 60) * 10) / 10 : 0;

  const { data: updated, error } = await supabase.from("order_items").update({
    blocked: false, blocked_reason: null, blocked_at: null, blocked_by: null, blocked_note: null,
  }).eq("id", itemId).eq("blocked", true).select("id").maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!updated) return NextResponse.json({ error: "Item was already unblocked" }, { status: 409 });

  await logOrderEvent({ orderId: item.order_id, orderItemId: itemId, actorId: user.id,
    eventType: 'unblocked', payload: { item_name: item.name, blocked_hours: blockedHours } });

  return NextResponse.json({ success: true });
}
