import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("workers")
    .select("id, name, department, phone, active, created_at")
    .order("name");

  if (error) return internalErrorResponse("Workers GET", error);
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const auth = await requireWorkshopAuth(true);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "Worker name is required" }, { status: 400 });
    }

    const department =
      typeof body.department === "string" ? body.department.trim() || null : null;
    const phone = typeof body.phone === "string" ? body.phone.trim() || null : null;
    const active = typeof body.active === "boolean" ? body.active : true;

    const { data, error } = await auth.supabase
      .from("workers")
      .insert({ name, department, phone, active })
      .select("id, name, department, phone, active, created_at")
      .single();

    if (error) return internalErrorResponse("Workers POST", error);
    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    return internalErrorResponse("Workers POST", err);
  }
}
