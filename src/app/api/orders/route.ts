import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";
import { pickCreateOrderFields } from "@/lib/security/orders";

export const dynamic = "force-dynamic";

const DEFAULT_PAGE_LIMIT = 100;
const MAX_PAGE_LIMIT = 200;

export async function GET(request: Request) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const customerId = searchParams.get("customer_id");
  const search = searchParams.get("search")?.trim();
  const pageParam = searchParams.get("page");
  const limitParam = searchParams.get("limit");
  const mode = searchParams.get("mode");

  const limit = Math.min(
    MAX_PAGE_LIMIT,
    Math.max(1, Number(limitParam) || DEFAULT_PAGE_LIMIT)
  );
  const page = pageParam ? Math.max(1, Number(pageParam) || 1) : null;
  const from = page ? (page - 1) * limit : 0;
  const to = from + limit - 1;

  const selectFields =
    mode === "summary"
      ? "id, order_number, status, priority, delivery_date, customers ( id, name )"
      : `
        id, order_number, customer_id, owner_id, track, status, current_stage_key,
        priority, delivery_date, description, quoted_amount, deleted_at, created_at, created_by,
        customers ( id, name, phone ),
        owner:users!owner_id ( id, full_name ),
        order_items ( id, name, status, track, current_stage_key ),
        payment_ledger ( amount )
      `;

  let query = supabase
    .from("orders")
    .select(selectFields, page ? { count: "exact" } : undefined)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status && status !== "all") {
    query = query.eq("status", status);
  }
  if (customerId) {
    query = query.eq("customer_id", customerId);
  }
  if (search) {
    query = query.ilike("order_number", `%${search}%`);
  }

  const { data, count, error } = await query;

  if (error) {
    return internalErrorResponse("Orders GET", error);
  }

  if (page !== null) {
    return NextResponse.json({ data: data ?? [], count: count ?? 0, page, limit });
  }

  return NextResponse.json(data ?? []);
}

export async function POST(request: Request) {
  const auth = await requireWorkshopAuth(false);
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
    return internalErrorResponse("Orders POST", error);
  }

  return NextResponse.json(data, { status: 201 });
}
