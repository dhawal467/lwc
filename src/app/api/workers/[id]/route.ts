import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(true);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const { active, name, department, phone } = body;

    const updateData: {
      active?: boolean;
      name?: string;
      department?: string | null;
      phone?: string | null;
    } = {};

    if (typeof active === "boolean") updateData.active = active;
    if (typeof name === "string" && name.trim()) updateData.name = name.trim();
    if (typeof department === "string" || department === null) {
      updateData.department = typeof department === "string" ? department.trim() || null : null;
    }
    if (typeof phone === "string" || phone === null) {
      updateData.phone = typeof phone === "string" ? phone.trim() || null : null;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    const { data, error } = await auth.supabase
      .from("workers")
      .update(updateData)
      .eq("id", id)
      .select("id, name, department, phone, active, created_at")
      .single();

    if (error) return internalErrorResponse("Worker PATCH", error);
    return NextResponse.json(data);
  } catch (err) {
    return internalErrorResponse("Worker PATCH", err);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(true);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  const { error } = await auth.supabase
    .from("workers")
    .delete()
    .eq("id", id);

  if (error) return internalErrorResponse("Worker DELETE", error);
  return NextResponse.json({ success: true });
}
