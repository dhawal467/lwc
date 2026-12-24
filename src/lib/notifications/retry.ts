import { createServiceRoleClient } from "@/lib/supabase/service";
import { getConfig, sendPhotoMessage, sendTextMessage } from "@/lib/notifications/telegram";
import { buildTemplate } from "@/lib/notifications/templates";

export interface NotificationQueueRow {
  id: string;
  event_id: string | null;
  order_id: string;
  order_item_id: string | null;
  event_type: string;
  payload: Record<string, unknown>;
  photo_url: string | null;
  status: string;
  retry_count: number;
  max_retries: number;
  scheduled_for?: string;
  created_at?: string;
  processed_at?: string | null;
}

export interface RetryBatchResult {
  processed: number;
  sent: number;
  retried: number;
  deadLettered: number;
}

export async function processNotificationQueue(options?: {
  limit?: number;
  specificId?: string;
  actorId?: string;
}): Promise<RetryBatchResult> {
  const result: RetryBatchResult = {
    processed: 0,
    sent: 0,
    retried: 0,
    deadLettered: 0,
  };

  if (!getConfig()) {
    return result;
  }

  const supabase = createServiceRoleClient(options?.actorId);
  const nowIso = new Date().toISOString();

  let candidateQuery = supabase
    .from("notification_queue")
    .select(
      "id, event_id, order_id, order_item_id, event_type, payload, photo_url, status, retry_count, max_retries"
    )
    .eq("status", "pending");

  if (options?.specificId) {
    candidateQuery = candidateQuery.eq("id", options.specificId);
  } else {
    candidateQuery = candidateQuery
      .lte("scheduled_for", nowIso)
      .order("created_at", { ascending: true })
      .limit(options?.limit ?? 20);
  }

  const { data: candidates, error: fetchError } = options?.specificId
    ? await candidateQuery.limit(1)
    : await candidateQuery;

  if (fetchError || !candidates || candidates.length === 0) {
    return result;
  }

  for (const row of candidates as NotificationQueueRow[]) {
    // Optimistically lock row from pending -> processing so parallel triggers never duplicate sends
    const { data: claimed } = await supabase
      .from("notification_queue")
      .update({ status: "processing" })
      .eq("id", row.id)
      .eq("status", "pending")
      .select(
        "id, event_id, order_id, order_item_id, event_type, payload, photo_url, status, retry_count, max_retries"
      )
      .maybeSingle();

    if (!claimed) continue;

    result.processed += 1;
    const claimedRow = claimed as NotificationQueueRow;
    const template = buildTemplate(claimedRow.event_type, claimedRow.payload || {});
    const photoUrl = claimedRow.photo_url || template.photoUrl;

    const sendRes = photoUrl
      ? await sendPhotoMessage(photoUrl, template.text)
      : await sendTextMessage(template.text);

    await supabase.from("notification_log").insert({
      order_id: claimedRow.order_id,
      order_item_id: claimedRow.order_item_id || null,
      event_id: claimedRow.event_id || null,
      channel: "telegram",
      message_type: claimedRow.event_type,
      message_content: template.text,
      photo_url: photoUrl || null,
      status: sendRes.ok ? "sent" : "failed",
      error_message: sendRes.error || null,
      telegram_message_id: sendRes.messageId || null,
    });

    if (sendRes.ok) {
      await supabase
        .from("notification_queue")
        .update({
          status: "sent",
          processed_at: new Date().toISOString(),
        })
        .eq("id", claimedRow.id);
      result.sent += 1;
    } else {
      const nextRetry = (claimedRow.retry_count || 0) + 1;
      const maxRetries = claimedRow.max_retries || 3;

      if (nextRetry >= maxRetries) {
        await supabase
          .from("notification_queue")
          .update({
            status: "dead_letter",
            retry_count: nextRetry,
            processed_at: new Date().toISOString(),
          })
          .eq("id", claimedRow.id);
        result.deadLettered += 1;
      } else {
        const waitMinutes = Math.min(15, Math.pow(5, nextRetry - 1));
        const nextScheduled = new Date(Date.now() + waitMinutes * 60_000).toISOString();
        await supabase
          .from("notification_queue")
          .update({
            status: "pending",
            retry_count: nextRetry,
            scheduled_for: nextScheduled,
          })
          .eq("id", claimedRow.id);
        result.retried += 1;
      }
    }
  }

  return result;
}
