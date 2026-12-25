import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";
import { isUuid } from "@/lib/treasury/validators";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = ["deposited", "cleared", "bounced", "extended", "cancelled"];

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid cheque ID" }, { status: 400 });
  }

  try {
    const { status, new_date, notes } = await request.json();

    if (!ALLOWED_STATUSES.includes(status)) {
      return NextResponse.json({ error: "Invalid target cheque status" }, { status: 400 });
    }

    const { error } = await auth.supabase.rpc("fm_rpc_update_cheque_status", {
      p_cheque_id: id,
      p_new_status: status,
      p_user_id: auth.user.id,
      p_new_date:
        typeof new_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(new_date)
          ? new_date
          : null,
      p_notes: typeof notes === "string" ? notes.trim() || null : null,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to update cheque status";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
