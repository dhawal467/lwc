import { NextResponse } from "next/server";
import { sendBackOrderItemToStage } from "@/lib/fsm/engine";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";

export async function POST(
  request: Request,
  { params }: { params: { itemId: string } }
) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  try {
    const { targetStageKey } = await request.json();
    if (!targetStageKey || typeof targetStageKey !== "string") {
      return NextResponse.json({ error: "targetStageKey is required" }, { status: 400 });
    }

    await sendBackOrderItemToStage(params.itemId, targetStageKey, auth.user.id);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to send back item";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
