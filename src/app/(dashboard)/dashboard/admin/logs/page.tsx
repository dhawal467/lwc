import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AuditLogEntry } from "./LogsTable";
import { LogsConsoleTabs } from "./LogsConsoleTabs";
import { Activity } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "System Logs | FurnitureMFG",
  description: "Admin audit log — see who changed what and when.",
};

async function fetchLogs(): Promise<AuditLogEntry[]> {
  // Use the service-role client so the FK join to public.users works
  // regardless of RLS. Admin-only access is enforced above in the page guard.
  const { createServiceRoleClient } = await import("@/lib/supabase/service");
  const supabase = createServiceRoleClient();

  const { data, error } = await supabase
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
      users ( full_name )
    `
    )
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) {
    console.error("[Logs Page] fetchLogs error:", error);
    return [];
  }

  type LogRow = {
    id: string;
    table_name: string;
    record_id: string;
    action: string;
    old_data: Record<string, unknown> | null;
    new_data: Record<string, unknown> | null;
    changed_by: string | null;
    created_at: string;
    users?: { full_name?: string | null } | null;
  };

  return (data as LogRow[] ?? []).map((log) => {
    // users join returns an object (many-to-one) or null when changed_by is NULL
    const fullName = Array.isArray(log.users)
      ? (log.users[0] as { full_name?: string | null } | undefined)?.full_name
      : log.users?.full_name;

    const changed_by_name = fullName
      ? fullName
      : log.changed_by
        ? "Unknown User"   // UUID captured but name lookup failed
        : "System";        // No actor recorded (automated / old entry)

    return {
      id: log.id,
      table_name: log.table_name,
      record_id: log.record_id,
      action: log.action as "INSERT" | "UPDATE" | "DELETE",
      old_data: log.old_data,
      new_data: log.new_data,
      changed_by: log.changed_by,
      changed_by_name,
      created_at: log.created_at,
    };
  });
}


export default async function AdminLogsPage() {
  const supabase = await createClient();

  // ── Admin guard ──────────────────────────────────────────────
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") {
    redirect("/dashboard");
  }
  // ─────────────────────────────────────────────────────────────

  const logs = await fetchLogs();

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-soft flex items-center justify-center">
            <Activity className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-display font-bold text-text-primary">
              System Logs
            </h1>
            <p className="text-sm text-text-muted mt-0.5">
              Full audit trail of all data changes across the platform.
            </p>
          </div>
        </div>

        {/* Live indicator */}
        <div className="flex items-center gap-2 text-xs text-text-muted bg-surface border border-border rounded-full px-3 py-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          Latest 500 entries
        </div>
      </div>

      {/* Audit & Notification Delivery Tabs */}
      <LogsConsoleTabs logs={logs} />
    </div>
  );
}
