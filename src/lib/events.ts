import { createServiceRoleClient } from "@/lib/supabase/service";
import { STAGE_LABELS, BLOCK_REASON_LABELS } from "@/lib/design-constants";
import { sendNotification } from "@/lib/notifications/send";

type EventType =
  | "note"
  | "stage_change"
  | "blocked"
  | "unblocked"
  | "payment"
  | "ownership_change"
  | "item_added"
  | "item_cancelled"
  | "delivery_date_changed"
  | "qc_result"
  | "photo_uploaded"
  | "order_created"
  | "order_confirmed"
  | "order_hold"
  | "order_resume"
  | "item_confirmed";

export async function logOrderEvent(params: {
  orderId: string;
  orderItemId?: string;
  actorId?: string;
  eventType: EventType;
  payload?: Record<string, unknown>;
}): Promise<{ id: string } | null> {
  const supabase = createServiceRoleClient(params.actorId);
  const enrichedPayload: Record<string, unknown> = { ...(params.payload || {}) };

  const [actorRes, orderRes, itemRes, fromUserRes, toUserRes] = await Promise.all([
    params.actorId
      ? supabase.from("users").select("full_name").eq("id", params.actorId).single()
      : Promise.resolve({ data: null }),
    supabase
      .from("orders")
      .select("order_number, customers ( name )")
      .eq("id", params.orderId)
      .single(),
    params.orderItemId
      ? supabase
          .from("order_items")
          .select("name, photo_url")
          .eq("id", params.orderItemId)
          .single()
      : Promise.resolve({ data: null }),
    params.eventType === "ownership_change" && enrichedPayload.from_id
      ? supabase
          .from("users")
          .select("full_name")
          .eq("id", enrichedPayload.from_id as string)
          .single()
      : Promise.resolve({ data: null }),
    params.eventType === "ownership_change" && enrichedPayload.to_id
      ? supabase
          .from("users")
          .select("full_name")
          .eq("id", enrichedPayload.to_id as string)
          .single()
      : Promise.resolve({ data: null }),
  ]);

  enrichedPayload.actor_name = params.actorId
    ? actorRes.data?.full_name || "Unknown User"
    : "System";

  if (orderRes.data) {
    enrichedPayload.order_number = orderRes.data.order_number;
    const customer = Array.isArray(orderRes.data.customers)
      ? orderRes.data.customers[0]
      : orderRes.data.customers;
    enrichedPayload.customer_name = customer?.name || null;
    enrichedPayload.order_id = params.orderId;
  }

  if (itemRes.data) {
    enrichedPayload.item_name = enrichedPayload.item_name || itemRes.data.name;
    enrichedPayload.item_photo_url = enrichedPayload.item_photo_url || itemRes.data.photo_url;
  }

  if (enrichedPayload.from_stage) {
    enrichedPayload.from_stage_label =
      STAGE_LABELS[enrichedPayload.from_stage as string] || enrichedPayload.from_stage;
  }
  if (enrichedPayload.to_stage) {
    enrichedPayload.to_stage_label =
      STAGE_LABELS[enrichedPayload.to_stage as string] || enrichedPayload.to_stage;
  }
  if (enrichedPayload.reason) {
    enrichedPayload.block_reason_label =
      BLOCK_REASON_LABELS[enrichedPayload.reason as string] || enrichedPayload.reason;
  }

  if (params.eventType === "ownership_change") {
    if (enrichedPayload.from_id) {
      enrichedPayload.from_owner_name = fromUserRes.data?.full_name || "Unknown User";
    }
    if (enrichedPayload.to_id) {
      enrichedPayload.to_owner_name = toUserRes.data?.full_name || "Unknown User";
    }
  }

  const { data: event, error } = await supabase
    .from("order_events")
    .insert({
      order_id: params.orderId,
      order_item_id: params.orderItemId || null,
      actor_id: params.actorId || null,
      event_type: params.eventType,
      payload: enrichedPayload,
    })
    .select("id")
    .single();

  if (error) {
    console.error(`[logOrderEvent] Failed to log ${params.eventType}:`, error);
    return null;
  }

  if (event) {
    await sendNotification({
      eventId: event.id,
      orderId: params.orderId,
      orderItemId: params.orderItemId,
      eventType: params.eventType,
      payload: enrichedPayload,
    }).catch((err) => console.error("[Telegram] Notification failed:", err));
  }

  return event;
}
