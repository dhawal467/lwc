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

  const { data, error } = await auth.supabase
    .from("order_events")
    .select(
      `
      *,
      actor:users!actor_id ( id, full_name )
    `
    )
    .eq("order_id", id)
    .order("created_at", { ascending: false });

  if (error) return internalErrorResponse("Order Events GET", error);
  return NextResponse.json(data);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  try {
    const { content, order_item_id } = await request.json();

    if (typeof content !== "string" || !content.trim()) {
      return NextResponse.json({ error: "Content is required" }, { status: 400 });
    }

    const { data, error } = await auth.supabase
      .from("order_events")
      .insert({
        order_id: id,
        order_item_id: order_item_id || null,
        actor_id: auth.user.id,
        event_type: "note",
        payload: { content: content.trim() },
      })
      .select()
      .single();

    if (error) return internalErrorResponse("Order Events POST", error);
    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    return internalErrorResponse("Order Events POST", err);
  }
}
