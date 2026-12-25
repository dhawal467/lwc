import { NextResponse } from "next/server";
import { advanceOrderItemStage } from "@/lib/fsm/engine";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { itemId } = await params;

  try {
    await advanceOrderItemStage(itemId, auth.user.id);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to advance item stage";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
