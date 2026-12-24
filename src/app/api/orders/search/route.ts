import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");

  if (!q || !q.trim()) {
    return NextResponse.json([]);
  }

  const selectFields = `
    id,
    order_number,
    customers!inner ( name ),
    order_items ( id, name, blocked, deleted_at )
  `;

  // Run two queries in parallel: one by order_number, one by customer name.
  // PostgREST's or() with joined-column filters is unreliable, so we do this instead.
  const [byNumber, byCustomer] = await Promise.all([
    supabase
      .from("orders")
      .select(selectFields)
      .ilike("order_number", `%${q}%`)
      .is("deleted_at", null)
      .not("status", "eq", "completed")
      .limit(5),
    supabase
      .from("orders")
      .select(selectFields)
      .ilike("customers.name", `%${q}%`)
      .is("deleted_at", null)
      .not("status", "eq", "completed")
      .limit(5),
  ]);

  if (byNumber.error) return internalErrorResponse("Orders Search byNumber", byNumber.error);
  if (byCustomer.error) return internalErrorResponse("Orders Search byCustomer", byCustomer.error);

  // Merge and deduplicate by id, cap at 8 results
  const seen = new Set<string>();
  const merged = [...(byNumber.data || []), ...(byCustomer.data || [])].filter(o => {
    if (seen.has(o.id)) return false;
    seen.add(o.id);
    return true;
  }).slice(0, 8);

  const results = merged.map(o => ({
    id: o.id,
    order_number: o.order_number,
    customer_name: (o.customers as { name?: string } | null)?.name || "Unknown",
    items: (o.order_items || []).filter((item) => !(item as { deleted_at?: string | null }).deleted_at),
  }));

  return NextResponse.json(results);
}
