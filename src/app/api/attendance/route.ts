import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");

  let query = auth.supabase
    .from("attendance")
    .select("id, worker_id, date, status, shifts_worked, notes");
  if (startDate) query = query.gte("date", startDate);
  if (endDate) query = query.lte("date", endDate);

  const { data, error } = await query;
  if (error) return internalErrorResponse("Attendance GET", error);
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;

  try {
    const { worker_id, date, status, shifts_worked } = await req.json();
    if (!worker_id || !date) {
      return NextResponse.json(
        { error: "worker_id and date are required" },
        { status: 400 }
      );
    }

    const resolvedStatus = status ?? (shifts_worked > 0 ? "present" : "absent");
    const resolvedShifts = shifts_worked ?? (status === "present" ? 1.0 : 0);

    const { data, error } = await auth.supabase
      .from("attendance")
      .upsert(
        { worker_id, date, status: resolvedStatus, shifts_worked: resolvedShifts },
        { onConflict: "worker_id,date" }
      )
      .select("id, worker_id, date, status, shifts_worked, notes")
      .single();

    if (error) return internalErrorResponse("Attendance POST", error);
    return NextResponse.json(data);
  } catch (err) {
    return internalErrorResponse("Attendance POST", err);
  }
}
