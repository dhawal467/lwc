import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";
import { createServiceRoleClient } from "@/lib/supabase/service";
import { isSafeStorageOrHttpsUrl } from "@/lib/security/uploads";

export const dynamic = "force-dynamic";

const RECEIPT_PREFIX = "storage://treasury-receipts/";
const SIGNED_URL_TTL_SECONDS = 300;

export async function GET(request: Request) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const rawPath = searchParams.get("path")?.trim() || "";

  if (!rawPath || !isSafeStorageOrHttpsUrl(rawPath, process.env.NODE_ENV !== "production")) {
    return NextResponse.json({ error: "Invalid receipt path" }, { status: 400 });
  }

  // Legacy HTTPS receipt URLs pass through safely
  if (rawPath.startsWith("https://") || rawPath.startsWith("http://")) {
    return NextResponse.json({ url: rawPath, expiresIn: SIGNED_URL_TTL_SECONDS });
  }

  if (rawPath.startsWith("storage://") && !rawPath.startsWith(RECEIPT_PREFIX)) {
    return NextResponse.json({ error: "Unsupported receipt storage bucket" }, { status: 400 });
  }

  const objectPath = rawPath.startsWith(RECEIPT_PREFIX)
    ? rawPath.slice(RECEIPT_PREFIX.length)
    : rawPath.replace(/^\/+/, "");

  if (!objectPath || objectPath.includes("..")) {
    return NextResponse.json({ error: "Invalid receipt object key" }, { status: 400 });
  }

  const serviceSupabase = createServiceRoleClient(auth.user.id);
  const { data, error } = await serviceSupabase.storage
    .from("treasury-receipts")
    .createSignedUrl(objectPath, SIGNED_URL_TTL_SECONDS);

  if (error || !data?.signedUrl) {
    return internalErrorResponse("Treasury Receipt SignedURL", error || "No URL");
  }

  return NextResponse.json({ url: data.signedUrl, expiresIn: SIGNED_URL_TTL_SECONDS });
}
