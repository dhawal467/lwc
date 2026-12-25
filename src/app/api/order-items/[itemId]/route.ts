/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { recalculateOrderStatus } from "@/lib/fsm/engine";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;
  const { itemId } = await params;

  try {
    const { data: existingItem, error: fetchErr } = await supabase
      .from("order_items")
      .select("id, status, deleted_at")
      .eq("id", itemId)
      .single();

    if (fetchErr || !existingItem || existingItem.deleted_at) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    if (["dispatched", "completed", "cancelled"].includes(existingItem.status)) {
      return NextResponse.json(
        { error: `Cannot edit item in ${existingItem.status} status` },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { name, description, unit_price, photo_url, quantity } = body;

    if (quantity !== undefined) {
      if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity <= 0) {
        return NextResponse.json(
          { error: "Quantity must be a positive integer" },
          { status: 400 }
        );
      }
    }

    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (unit_price !== undefined) {
      if (unit_price !== null) {
        const numPrice = Number(unit_price);
        if (!Number.isFinite(numPrice) || numPrice < 0) {
          return NextResponse.json(
            { error: "unit_price must be a non-negative number" },
            { status: 400 }
          );
        }
        updateData.unit_price = numPrice;
      } else {
        updateData.unit_price = null;
      }
    }
    if (photo_url !== undefined) updateData.photo_url = photo_url;
    if (quantity !== undefined) updateData.quantity = quantity;

    const { data: updatedItem, error } = await supabase
      .from("order_items")
      .update(updateData)
      .eq("id", itemId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(updatedItem);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { itemId } = await params;

  // 1. Fetch the item to check status
  const { data: item, error: fetchError } = await supabase
    .from("order_items")
    .select("status, order_id")
    .eq("id", itemId)
    .single();

  if (fetchError || !item) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  if (item.status !== 'confirmed') {
    return NextResponse.json({ error: "Can only delete items in confirmed status" }, { status: 400 });
  }

  // 2. Soft-delete
  const { error: deleteError } = await supabase
    .from("order_items")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", itemId);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  await recalculateOrderStatus(item.order_id, user.id);

  return NextResponse.json({ success: true });
}
