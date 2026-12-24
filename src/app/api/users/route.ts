import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;

  const { data: users, error } = await auth.supabase
    .from("users")
    .select("id, full_name, role")
    .order("full_name", { ascending: true });

  if (error) return internalErrorResponse("Users GET", error);
  return NextResponse.json(users);
}
