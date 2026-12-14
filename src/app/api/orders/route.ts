import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { pickCreateOrderFields } from "@/lib/security/orders";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const supabase = createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const customer_id = searchParams.get("customer_id");

  let query = supabase
    .from("orders")
    .select(`
      *,
      customers ( id, name, phone ),
      owner:users!owner_id ( id, full_name ),
      order_items ( id, name, status, track, current_stage_key ),
      payment_ledger ( amount )
    `)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  if (customer_id) {
    query = query.eq("customer_id", customer_id);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase, user, role } = auth;

  const body = (await request.json()) as Record<string, unknown>;
  const sanitized = pickCreateOrderFields(body, role === "admin");
  if (!sanitized.ok) {
    return NextResponse.json({ error: sanitized.error }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("orders")
    .insert({
      ...sanitized.value,
      created_by: user.id,
      owner_id: user.id,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data, { status: 201 });
}
