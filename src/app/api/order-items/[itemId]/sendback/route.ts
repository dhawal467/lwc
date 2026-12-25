import { NextResponse } from "next/server";
import { sendBackOrderItemToStage } from "@/lib/fsm/engine";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { itemId } = await params;

  try {
    const { targetStageKey } = await request.json();
    if (!targetStageKey || typeof targetStageKey !== "string") {
      return NextResponse.json({ error: "targetStageKey is required" }, { status: 400 });
    }

    await sendBackOrderItemToStage(itemId, targetStageKey, auth.user.id);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to send back item";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
