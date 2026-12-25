import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";
import { logOrderEvent } from "@/lib/events";
import { isSafeStorageOrHttpsUrl } from "@/lib/security/uploads";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  const { data: items, error } = await auth.supabase
    .from("order_items")
    .select("*")
    .eq("order_id", id)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  if (error) return internalErrorResponse("Order Items GET", error);
  return NextResponse.json(items);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await params;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const { name, track, description, unit_price, quantity, photo_url } = body;

    if (typeof name !== "string" || name.trim() === "") {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    if (track !== "A" && track !== "B") {
      return NextResponse.json({ error: "Track must be 'A' or 'B'" }, { status: 400 });
    }

    const qty = quantity !== undefined && quantity !== null && quantity !== "" ? Number(quantity) : 1;
    if (!Number.isInteger(qty) || qty < 1) {
      return NextResponse.json({ error: "Quantity must be a positive integer" }, { status: 400 });
    }

    let parsedPrice: number | null = null;
    if (unit_price !== undefined && unit_price !== null && unit_price !== "") {
      parsedPrice = Number(unit_price);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        return NextResponse.json(
          { error: "Unit price must be 0 or greater" },
          { status: 400 }
        );
      }
    }

    let safePhotoUrl: string | null = null;
    if (typeof photo_url === "string" && photo_url.trim() !== "") {
      if (!isSafeStorageOrHttpsUrl(photo_url, process.env.NODE_ENV !== "production")) {
        return NextResponse.json(
          { error: "Invalid photo_url scheme" },
          { status: 400 }
        );
      }
      safePhotoUrl = photo_url.trim();
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id")
      .eq("id", id)
      .is("deleted_at", null)
      .single();

    if (orderError || !order) {
      return NextResponse.json({ error: "Parent order not found or deleted" }, { status: 404 });
    }

    const { data: newItem, error: insertError } = await supabase
      .from("order_items")
      .insert([
        {
          order_id: id,
          name: name.trim(),
          track,
          description: typeof description === "string" ? description.trim() || null : null,
          unit_price: parsedPrice,
          quantity: qty,
          status: "confirmed",
          photo_url: safePhotoUrl,
        },
      ])
      .select()
      .single();

    if (insertError) return internalErrorResponse("Order Items POST", insertError);

    try {
      await logOrderEvent({
        orderId: id,
        orderItemId: newItem.id,
        actorId: user.id,
        eventType: "item_added",
        payload: { item_name: newItem.name, track: newItem.track },
      });
    } catch {
      /* ignore event logging errors */
    }

    return NextResponse.json(newItem, { status: 201 });
  } catch (err) {
    return internalErrorResponse("Order Items POST", err);
  }
}
