import { NextResponse } from "next/server";
import { recalculateOrderStatus } from "@/lib/fsm/engine";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { itemId } = await params;

  try {
    const { data: item, error: fetchError } = await auth.supabase
      .from("order_items")
      .select("id, order_id, status")
      .eq("id", itemId)
      .is("deleted_at", null)
      .single();

    if (fetchError || !item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    let newStatus = item.status;
    if (item.status === "in_production") {
      newStatus = "on_hold";
    } else if (item.status === "on_hold") {
      newStatus = "in_production";
    } else {
      return NextResponse.json(
        { error: "Item must be 'in_production' or 'on_hold' to toggle hold" },
        { status: 400 }
      );
    }

    const { error: updateError } = await auth.supabase
      .from("order_items")
      .update({ status: newStatus })
      .eq("id", itemId)
      .is("deleted_at", null);

    if (updateError) return internalErrorResponse("Item Hold POST", updateError);

    await recalculateOrderStatus(item.order_id, auth.user.id);

    return NextResponse.json({ status: newStatus });
  } catch (err) {
    return internalErrorResponse("Item Hold POST", err);
  }
}
