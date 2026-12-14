import { sendBackToStage } from "@/lib/fsm/engine";
import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;

  try {
    const { targetStageKey } = await request.json();
    if (!targetStageKey) {
      return NextResponse.json({ error: "targetStageKey is required" }, { status: 400 });
    }

    await sendBackToStage(params.id, targetStageKey, auth.user.id);
    return NextResponse.json({ message: "Order sent back to previous stage successfully" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to send back order";
    console.error("Send Back Error:", error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
