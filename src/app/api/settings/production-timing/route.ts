import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("production_stage_config")
    .select("id, track, stage_key, expected_hours, created_at, updated_at")
    .order("track", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) return internalErrorResponse("Production Timing GET", error);
  return NextResponse.json(data);
}

export async function PUT(request: Request) {
  const auth = await requireWorkshopAuth(true);
  if (!auth.ok) return auth.response;

  try {
    const { configs } = await request.json();

    if (!Array.isArray(configs)) {
      return NextResponse.json({ error: "Configs must be an array" }, { status: 400 });
    }

    const results = await Promise.all(
      configs.map(async (c: { id: string; expected_hours: number }) => {
        const { data, error } = await auth.supabase
          .from("production_stage_config")
          .update({ expected_hours: c.expected_hours, updated_at: new Date().toISOString() })
          .eq("id", c.id)
          .select("id, track, stage_key, expected_hours, created_at, updated_at")
          .single();

        if (error) throw error;
        return data;
      })
    );

    return NextResponse.json(results);
  } catch (err) {
    return internalErrorResponse("Production Timing PUT", err);
  }
}
