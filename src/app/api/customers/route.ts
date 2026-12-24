import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

const DEFAULT_CUSTOMERS_LIMIT = 200;
const MAX_CUSTOMERS_LIMIT = 500;

export async function GET(request: Request) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode");
  const search = searchParams.get("search")?.trim();
  const pageParam = searchParams.get("page");
  const limitParam = searchParams.get("limit");

  const limit = Math.min(
    MAX_CUSTOMERS_LIMIT,
    Math.max(1, Number(limitParam) || DEFAULT_CUSTOMERS_LIMIT)
  );
  const page = pageParam ? Math.max(1, Number(pageParam) || 1) : null;
  const from = page ? (page - 1) * limit : 0;
  const to = from + limit - 1;

  const columns =
    mode === "summary"
      ? "id, name, phone"
      : "id, name, phone, address, notes, created_at";

  let query = auth.supabase
    .from("customers")
    .select(columns, page ? { count: "exact" } : undefined)
    .order("name", { ascending: true })
    .range(from, to);

  if (search) {
    query = query.or(`name.ilike.%${search}%,phone.ilike.%${search}%`);
  }

  const { data: customers, count, error } = await query;

  if (error) return internalErrorResponse("Customers GET", error);

  if (page !== null) {
    return NextResponse.json({ data: customers ?? [], count: count ?? 0, page, limit });
  }

  return NextResponse.json(customers ?? []);
}

export async function POST(request: Request) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const { name, phone, address, notes } = body as {
    name?: string;
    phone?: string;
    address?: string;
    notes?: string;
  };

  if (!name?.trim()) {
    return NextResponse.json({ error: "Customer name is required." }, { status: 400 });
  }
  if (!phone?.trim()) {
    return NextResponse.json({ error: "Phone number is required." }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from("customers")
    .insert({
      name: name.trim(),
      phone: phone.trim(),
      address: address?.trim() || null,
      notes: notes?.trim() || null,
    })
    .select("id, name, phone, address, notes, created_at")
    .single();

  if (error) return internalErrorResponse("Customers POST", error);
  return NextResponse.json(data, { status: 201 });
}
