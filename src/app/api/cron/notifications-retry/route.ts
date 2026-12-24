import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { processNotificationQueue } from "@/lib/notifications/retry";

export const dynamic = "force-dynamic";

function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return false;
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) return false;

  const expectedDigest = crypto.createHash("sha256").update(secret).digest();
  const actualDigest = crypto.createHash("sha256").update(token).digest();
  return crypto.timingSafeEqual(expectedDigest, actualDigest);
}

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await processNotificationQueue();
    return NextResponse.json({ success: true, ...summary });
  } catch (err) {
    console.error("[Cron Notifications Retry]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
