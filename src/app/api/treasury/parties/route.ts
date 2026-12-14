import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("fm_view_party_balances")
    .select("*")
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ parties: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  try {
    const { name, type, phone_number, default_company } = await request.json();

    if (typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ error: "Party name is required" }, { status: 400 });
    }
    if (type !== "client" && type !== "vendor" && type !== "karigar") {
      return NextResponse.json(
        { error: "Party type must be client, vendor, or karigar" },
        { status: 400 }
      );
    }

    const company =
      default_company === "laxmi_industries" ? "laxmi_industries" : "laxmi_wood_craft";

    const { data, error } = await auth.supabase
      .from("fm_nodes")
      .insert({
        name: name.trim(),
        type,
        phone_number: typeof phone_number === "string" ? phone_number.trim() || null : null,
        default_company: company,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ party: data }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to create party";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
