import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireWorkshopAuth(true);
    if (!auth.ok) return auth.response;

    const { data: logs, error } = await auth.supabase
      .from("audit_logs")
      .select(
        `
        id,
        table_name,
        record_id,
        action,
        old_data,
        new_data,
        changed_by,
        created_at,
        users!audit_logs_changed_by_fkey ( full_name )
      `
      )
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) return internalErrorResponse("Admin Logs API", error);

    type LogRow = {
      id: string;
      table_name: string;
      record_id: string;
      action: string;
      old_data: Record<string, unknown> | null;
      new_data: Record<string, unknown> | null;
      changed_by: string | null;
      created_at: string;
      users?: { full_name?: string } | null;
    };
    const flattened = ((logs as LogRow[] | null) ?? []).map((log) => ({
      id: log.id,
      table_name: log.table_name,
      record_id: log.record_id,
      action: log.action,
      old_data: log.old_data,
      new_data: log.new_data,
      changed_by: log.changed_by,
      changed_by_name: log.users?.full_name ?? "System",
      created_at: log.created_at,
    }));

    return NextResponse.json({ logs: flattened });
  } catch (err) {
    return internalErrorResponse("Admin Logs API", err);
  }
}
