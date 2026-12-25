import { createServiceRoleClient } from "@/lib/supabase/service";
import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireWorkshopAuth(false);
    if (!auth.ok) return auth.response;
    const { user } = auth;

    const { id } = await params;
    const { sanding_complete } = await request.json();

    if (typeof sanding_complete !== "boolean") {
      return NextResponse.json(
        { error: "Invalid payload: sanding_complete must be a boolean" },
        { status: 400 }
      );
    }

    // 3. Verify stage is active (in_progress) and parent item/order is not held/blocked
    const serviceSupabase = createServiceRoleClient(user.id);
    const { data: stageRow, error: stageFetchError } = await serviceSupabase
      .from("order_stages")
      .select("id, order_id, order_item_id, status")
      .eq("id", id)
      .single();

    if (stageFetchError || !stageRow) {
      return NextResponse.json({ error: "Stage not found" }, { status: 404 });
    }

    if (stageRow.status !== "in_progress") {
      return NextResponse.json(
        { error: "Sanding can only be updated on an in-progress stage" },
        { status: 400 }
      );
    }

    if (stageRow.order_item_id) {
      const { data: item } = await serviceSupabase
        .from("order_items")
        .select("blocked, status")
        .eq("id", stageRow.order_item_id)
        .single();
      if (!item || item.blocked || item.status !== "in_production") {
        return NextResponse.json(
          { error: "Order item must be in_production and unblocked" },
          { status: 400 }
        );
      }
    }

    const { data, error } = await serviceSupabase
      .from("order_stages")
      .update({ sanding_complete })
      .eq("id", id)
      .eq("status", "in_progress")
      .select()
      .maybeSingle();

    if (error) {
      return internalErrorResponse("Sanding API", error);
    }
    if (!data) {
      return NextResponse.json(
        { error: "Stage is no longer in_progress" },
        { status: 409 }
      );
    }

    return NextResponse.json({ success: true, stage: data });
  } catch (error) {
    return internalErrorResponse("Sanding API", error);
  }
}
