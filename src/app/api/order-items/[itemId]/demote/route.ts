import { NextResponse } from "next/server";
import { demoteOrderItemStage } from "@/lib/fsm/engine";
import { requireWorkshopAuth } from "@/lib/auth/api-auth";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { itemId } = await params;

  try {
    await demoteOrderItemStage(itemId, auth.user.id);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to demote order item";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
