import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";
import { processNotificationQueue } from "@/lib/notifications/retry";
import { isUuid } from "@/lib/treasury/validators";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireWorkshopAuth(true);
  if (!auth.ok) return auth.response;

  const [{ data: queue, error: qErr }, { data: recentLogs, error: lErr }] =
    await Promise.all([
      auth.supabase
        .from("notification_queue")
        .select(
          "id, order_id, order_item_id, event_type, payload, status, retry_count, max_retries, scheduled_for, created_at, processed_at"
        )
        .order("created_at", { ascending: false })
        .limit(100),
      auth.supabase
        .from("notification_log")
        .select("id, order_id, message_type, status, error_message, telegram_message_id, created_at")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

  if (qErr) return internalErrorResponse("Admin Notifications Queue GET", qErr);
  if (lErr) return internalErrorResponse("Admin Notifications Log GET", lErr);

  return NextResponse.json({
    queue: queue ?? [],
    logs: recentLogs ?? [],
  });
}

export async function POST(request: Request) {
  const auth = await requireWorkshopAuth(true);
  if (!auth.ok) return auth.response;

  try {
    const { queueId } = (await request.json()) as { queueId?: string };
    if (!isUuid(queueId)) {
      return NextResponse.json({ error: "Valid queueId is required" }, { status: 400 });
    }

    const result = await processNotificationQueue({
      specificId: queueId,
      actorId: auth.user.id,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return internalErrorResponse("Admin Notifications Retry POST", err);
  }
}
