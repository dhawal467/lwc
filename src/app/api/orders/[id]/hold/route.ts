import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  const serviceSupabase = createServiceRoleClient(auth.user.id);

  try {
    const { data: order, error: fetchError } = await serviceSupabase
      .from("orders")
      .select("id, status")
      .eq("id", id)
      .is("deleted_at", null)
      .single();

    if (fetchError || !order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    let newStatus = order.status;
    if (order.status === "in_production") {
      newStatus = "on_hold";
    } else if (order.status === "on_hold") {
      newStatus = "in_production";
    } else {
      return NextResponse.json(
        { error: `Cannot hold/resume order in status: ${order.status}` },
        { status: 400 }
      );
    }

    const { error: updateError } = await serviceSupabase
      .from("orders")
      .update({ status: newStatus })
      .eq("id", id)
      .is("deleted_at", null);

    if (updateError) return internalErrorResponse("Hold/Resume Order", updateError);

    return NextResponse.json({
      message: `Order status updated to ${newStatus}`,
      status: newStatus,
    });
  } catch (error) {
    return internalErrorResponse("Hold/Resume Order", error);
  }
}
