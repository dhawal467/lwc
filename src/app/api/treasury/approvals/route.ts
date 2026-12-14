import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { isUuid } from "@/lib/treasury/validators";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireTreasuryAuth(true);
  if (!auth.ok) return auth.response;

  try {
    const { entry_id, decision, rejection_reason } = await request.json();

    if (!isUuid(entry_id) || (decision !== "approved" && decision !== "rejected")) {
      return NextResponse.json(
        { error: "Valid entry_id and decision (approved | rejected) required" },
        { status: 400 }
      );
    }

    const { error } = await auth.supabase.rpc("fm_rpc_boss_decide_entry", {
      p_entry_id: entry_id,
      p_decision: decision,
      p_rejection_reason:
        typeof rejection_reason === "string" ? rejection_reason.trim() || null : null,
    });

    if (error) {
      const statusCode = error.message.toLowerCase().includes("forbidden") ? 403 : 400;
      return NextResponse.json({ error: error.message }, { status: statusCode });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Approval decision failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
