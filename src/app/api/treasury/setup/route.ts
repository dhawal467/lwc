import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireTreasuryAuth(true);
  if (!auth.ok) return auth.response;

  try {
    const { wallet_seeds = [], party_seeds = [], pdc_seeds = [] } = await request.json();

    const { error } = await auth.supabase.rpc("fm_rpc_seed_opening_balance", {
      p_wallet_seeds: wallet_seeds,
      p_party_seeds: party_seeds,
      p_pdc_seeds: pdc_seeds,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Opening balance setup failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
