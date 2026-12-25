import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { isUuid } from "@/lib/treasury/validators";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid EMI ID" }, { status: 400 });
  }

  const { data: entryId, error } = await auth.supabase.rpc("fm_rpc_post_emi_debit", {
    p_emi_id: id,
    p_logged_by: auth.user.id,
  });

  if (error) {
    const isDup = error.message.includes("EMI_ALREADY_POSTED");
    return NextResponse.json(
      { error: isDup ? "This EMI has already been posted for the current month" : error.message },
      { status: isDup ? 409 : 400 }
    );
  }

  return NextResponse.json({ success: true, entry_id: entryId }, { status: 201 });
}
