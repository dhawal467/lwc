import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(true);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  try {
    const { priority } = await request.json();

    if (typeof priority !== "boolean") {
      return NextResponse.json(
        { error: "Invalid payload: priority must be a boolean" },
        { status: 400 }
      );
    }

    const serviceSupabase = createServiceRoleClient(auth.user.id);
    const { data, error } = await serviceSupabase
      .from("orders")
      .update({ priority })
      .eq("id", id)
      .is("deleted_at", null)
      .select()
      .single();

    if (error || !data) {
      return error
        ? internalErrorResponse("Priority API", error)
        : NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, order: data });
  } catch (error) {
    return internalErrorResponse("Priority API", error);
  }
}
