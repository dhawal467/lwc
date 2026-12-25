import { advanceStage } from "@/lib/fsm/engine";
import { NextResponse } from "next/server";
import { requireTreasuryAuth } from "@/lib/treasury/api-auth";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTreasuryAuth(false);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  try {
    await advanceStage(id, auth.user.id);
    return NextResponse.json({ message: "Stage advanced successfully" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to advance stage";
    console.error("Advance Stage Error:", error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
