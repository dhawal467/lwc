import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;

  const { id } = await params;

  const [{ data: customer, error: customerError }, { data: orders, error: ordersError }] =
    await Promise.all([
      auth.supabase
        .from("customers")
        .select("id, name, phone, address, notes, created_at")
        .eq("id", id)
        .single(),
      auth.supabase
        .from("orders")
        .select(
          "id, order_number, status, priority, delivery_date, quoted_amount, created_at, deleted_at"
        )
        .eq("customer_id", id)
        .is("deleted_at", null)
        .order("created_at", { ascending: false }),
    ]);

  if (customerError) return internalErrorResponse("Customer GET", customerError);
  if (ordersError) return internalErrorResponse("Customer Orders GET", ordersError);

  return NextResponse.json({ customer, orders });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "No valid fields to update" },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "No valid fields to update" },
      { status: 400 }
    );
  }

  const ALLOWED_KEYS = ["name", "phone", "address", "notes"] as const;
  const updates: Record<string, unknown> = {};

  for (const key of ALLOWED_KEYS) {
    if (key in body && body[key] !== undefined) {
      const val = body[key];
      updates[key] = typeof val === "string" ? val.trim() : val;
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields to update" },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("customers")
    .update(updates)
    .eq("id", id)
    .select("id, name, phone, address, notes, created_at")
    .single();

  if (error) return internalErrorResponse("Customer PATCH", error);
  return NextResponse.json(data);
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;

  const { error } = await auth.supabase
    .from("customers")
    .delete()
    .eq("id", id);

  if (error) return internalErrorResponse("Customer DELETE", error);
  return NextResponse.json({ success: true });
}
