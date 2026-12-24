"use client";

import { useDashboardStats } from "@/hooks/use-dashboard-stats";

export function DashboardStatsCards() {
  const { data: stats, isLoading } = useDashboardStats();

  const cells = [
    {
      label: "Active Orders",
      value: isLoading ? "—" : stats?.activeOrders || 0,
      sub: "In workshop queue",
      tone: "text-text-primary",
      dot: "bg-primary",
    },
    {
      label: "Overdue Orders",
      value: isLoading ? "—" : stats?.overdueOrders || 0,
      sub: "Past promised date",
      tone: (stats?.overdueOrders || 0) > 0 ? "text-danger" : "text-text-primary",
      dot: (stats?.overdueOrders || 0) > 0 ? "bg-danger" : "bg-text-muted",
    },
    {
      label: "On Hold",
      value: isLoading ? "—" : stats?.onHoldOrders || 0,
      sub: "Blocked or paused orders",
      tone: (stats?.onHoldOrders || 0) > 0 ? "text-warning" : "text-text-primary",
      dot: "bg-warning",
    },
    {
      label: "Outstanding Balance",
      value: isLoading ? "—" : `₹${(stats?.totalOutstanding || 0).toLocaleString("en-IN")}`,
      sub: "Pending customer receivables",
      tone: "text-text-primary",
      dot: "bg-success",
      mono: true,
    },
  ];

  return (
    <div className="rounded-2xl border border-border/80 bg-surface/78 backdrop-blur-xl shadow-[var(--shadow-sm),inset_0_1px_0_0_rgba(255,255,255,0.7)] dark:shadow-[var(--shadow-sm),inset_0_1px_0_0_rgba(255,255,255,0.06)] overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
        {cells.map((cell) => (
          <div key={cell.label} className="p-5 sm:p-6 flex flex-col justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cell.dot}`} />
              <span className="text-xs font-medium text-text-secondary">
                {cell.label}
              </span>
            </div>

            <div>
              <div
                className={`text-[length:var(--text-kpi)] font-semibold leading-none tracking-tight tabular-nums ${
                  cell.mono ? "font-mono" : "font-display"
                } ${cell.tone}`}
              >
                {cell.value}
              </div>
              <p className="text-xs text-text-muted mt-2">{cell.sub}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
