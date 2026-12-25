import { NextResponse } from "next/server";
import { getMonthRangeIST } from "@/lib/date";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get("month");
  const { month: monthStr, startDate, endDate } = getMonthRangeIST(monthParam);

  const [
    { data: attendance, error: attError },
    { data: advances, error: advError },
  ] = await Promise.all([
    auth.supabase
      .from("worker_attendance_all")
      .select("id, worker_id, date, status, shifts_worked, notes")
      .eq("worker_id", id)
      .gte("date", startDate)
      .lte("date", endDate)
      .order("date", { ascending: true }),
    auth.supabase
      .from("worker_advances")
      .select("id, worker_id, date, amount, notes")
      .eq("worker_id", id)
      .gte("date", startDate)
      .lte("date", endDate)
      .order("date", { ascending: true }),
  ]);

  if (attError) return internalErrorResponse("Attendance Summary GET", attError);
  if (advError) return internalErrorResponse("Advances Summary GET", advError);

  const totalShifts =
    attendance?.reduce((sum, record) => sum + Number(record.shifts_worked || 0), 0) || 0;
  const totalAdvances =
    advances?.reduce((sum, record) => sum + Number(record.amount || 0), 0) || 0;

  return NextResponse.json({
    attendance: attendance || [],
    advances: advances || [],
    summary: {
      totalShifts,
      totalAdvances,
      month: monthStr,
    },
  });
}
