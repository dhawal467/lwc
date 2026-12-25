export const dynamic = "force-dynamic";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Columns,
  ArrowUpRight,
  Plus,
  Calendar,
  HardHat,
  Banknote,
  CheckCircle2,
  AlertCircle,
  Hammer,
  Sparkles,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { DashboardStatsCards } from "./components/DashboardStatsCards";
import { DownloadFinancialsButton } from "./components/DownloadFinancialsButton";
import { getTodayIST } from "@/lib/date";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let role = "manager";
  if (user) {
    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile) {
      role = profile.role;
    }
  }

  const isAdmin = role === "admin";
  const today = getTodayIST();

  const [{ data: recentOrders }, { data: overdueOrders }, { data: activeItems }] =
    await Promise.all([
      supabase
        .from("orders")
        .select(
          `
          id,
          order_number,
          status,
          created_at,
          customers ( name )
        `
        )
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("orders")
        .select(
          `
          id,
          order_number,
          status,
          delivery_date,
          customers ( name )
        `
        )
        .is("deleted_at", null)
        .lt("delivery_date", today)
        .not("status", "in", "(completed,dispatched,cancelled)")
        .order("delivery_date", { ascending: true })
        .limit(5),
      supabase
        .from("order_items")
        .select("current_stage_key, status")
        .is("deleted_at", null)
        .eq("status", "in_production"),
    ]);

  const stageCounts = {
    woodwork: 0,
    finish: 0,
    qc: 0,
    dispatch: 0,
  };

  (activeItems || []).forEach((item) => {
    const k = item.current_stage_key;
    if (k === "carpentry" || k === "frame_making") stageCounts.woodwork += 1;
    else if (k === "polish" || k === "upholstery") stageCounts.finish += 1;
    else if (k === "qc_check") stageCounts.qc += 1;
    else if (k === "dispatch") stageCounts.dispatch += 1;
  });

  const pipelineTiles = [
    { label: "Woodwork & Frame", count: stageCounts.woodwork, icon: Hammer },
    { label: "Polish & Upholstery", count: stageCounts.finish, icon: Sparkles },
    { label: "QC Inspection", count: stageCounts.qc, icon: ShieldCheck },
    { label: "Ready to Dispatch", count: stageCounts.dispatch, icon: Truck },
  ];

  const quickActions = [
    {
      title: "Production Kanban",
      desc: "Move items across carpentry, polish, and QC",
      href: "/dashboard/kanban",
      icon: Columns,
    },
    {
      title: "Create New Order",
      desc: "Log custom furniture specs & delivery date",
      href: "/dashboard/orders/new",
      icon: Plus,
    },
    {
      title: "Daily Attendance",
      desc: "Mark artisan shifts and cash advances",
      href: "/dashboard/workers",
      icon: HardHat,
    },
    {
      title: "Artisan Payroll",
      desc: "Review wages and freeze monthly settlements",
      href: "/dashboard/workers/payroll",
      icon: Banknote,
    },
    {
      title: "Delivery Schedule",
      desc: "Inspect upcoming dispatch commitments",
      href: "/dashboard/delivery",
      icon: Calendar,
    },
  ];

  return (
    <div className="space-y-6 md:space-y-8 max-w-7xl mx-auto">
      {/* Clean Typographic Title Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
        <div className="space-y-1">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
            Production Overview
          </h1>
          <p className="text-sm text-text-secondary font-body max-w-xl">
            Live queue across workshop stations. Delayed orders or overdue dispatch dates surface immediately below.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
          <Link href="/dashboard/kanban">
            <Button variant="secondary" className="gap-2">
              <Columns className="w-4 h-4 text-primary" />
              <span>Open Board</span>
            </Button>
          </Link>
          {isAdmin && <DownloadFinancialsButton />}
        </div>
      </div>

      {/* Unified KPI Hairline Container */}
      <DashboardStatsCards />

      {/* Live 4-Station Workshop Strip */}
      <div className="rounded-2xl border border-border/80 bg-surface/78 backdrop-blur-xl shadow-[var(--shadow-sm),inset_0_1px_0_0_rgba(255,255,255,0.7)] dark:shadow-[var(--shadow-sm),inset_0_1px_0_0_rgba(255,255,255,0.06)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border/80 flex items-center justify-between">
          <span className="text-xs font-medium text-text-secondary">
            Active Floor Stations
          </span>
          <Link
            href="/dashboard/kanban"
            className="inline-flex items-center gap-1 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            <span>Inspect board</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-border/80">
          {pipelineTiles.map((tile) => (
            <Link
              key={tile.label}
              href="/dashboard/kanban"
              className="group p-5 hover:bg-surface-raised/70 transition-colors flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-secondary group-hover:text-text-primary transition-colors">
                  {tile.label}
                </span>
                <tile.icon className="w-4 h-4 text-text-muted group-hover:text-primary transition-colors" />
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-mono font-semibold text-text-primary tabular-nums">
                  {tile.count}
                </span>
                <span className="text-[11px] text-text-muted">pieces</span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Asymmetrical Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Dominant Stage (7 cols): Recent Orders */}
        <Card className="lg:col-span-7 overflow-hidden">
          <CardHeader className="border-b border-border/80 flex flex-row items-center justify-between space-y-0 pb-4">
            <div>
              <CardTitle className="text-lg sm:text-xl font-display">
                Recent Workshop Orders
              </CardTitle>
              <p className="text-xs text-text-muted mt-1">
                Latest job cards entering the floor queue
              </p>
            </div>
            <Link
              href="/dashboard/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>View all</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="divide-y divide-border/70">
              {recentOrders && recentOrders.length > 0 ? (
                recentOrders.map((order) => {
                  const customerName =
                    (Array.isArray(order.customers)
                      ? order.customers[0]?.name
                      : (order.customers as { name?: string } | null)?.name) ||
                    "Walk-in Customer";

                  return (
                    <Link
                      key={order.id}
                      href={`/dashboard/orders/${order.id}`}
                      className="py-3.5 flex items-center justify-between gap-3 hover:bg-surface-raised/80 px-3 -mx-3 transition-colors rounded-xl cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="font-mono text-xs font-semibold text-primary bg-primary-soft/90 border border-primary/15 px-2.5 py-1 rounded-lg shrink-0 group-hover:bg-primary group-hover:text-white transition-colors">
                          {order.order_number}
                        </span>
                        <span className="font-body font-medium text-text-primary text-sm sm:text-base truncate">
                          {customerName}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary bg-surface-raised border border-border/80 px-2.5 py-1 rounded-full capitalize">
                          <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                          {order.status.replace("_", " ")}
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-text-muted group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                      </div>
                    </Link>
                  );
                })
              ) : (
                <div className="py-10 text-center text-text-secondary text-sm">
                  No recent orders found. Create your first job card to begin tracking.
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Secondary Column (5 cols): Overdue Watch + Quick Floor Actions */}
        <div className="lg:col-span-5 space-y-6">
          {/* Overdue Priority Card */}
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-border/80 flex flex-row items-center justify-between space-y-0 pb-4">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-danger" />
                <CardTitle className="text-lg font-display text-text-primary">
                  Overdue Watch
                </CardTitle>
              </div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-danger bg-danger-soft px-2 py-0.5 rounded-md">
                {overdueOrders?.length || 0} flagged
              </span>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="divide-y divide-border/70">
                {overdueOrders && overdueOrders.length > 0 ? (
                  overdueOrders.map((order) => {
                    const dueKey = String(order.delivery_date || "").split("T")[0];
                    const daysLate = dueKey
                      ? Math.max(
                          1,
                          Math.floor(
                            (Date.parse(`${today}T00:00:00Z`) -
                              Date.parse(`${dueKey}T00:00:00Z`)) /
                              (1000 * 60 * 60 * 24)
                          )
                        )
                      : 0;
                    const customerName =
                      (Array.isArray(order.customers)
                        ? order.customers[0]?.name
                        : (order.customers as { name?: string } | null)?.name) ||
                      "Unknown";

                    return (
                      <Link
                        key={order.id}
                        href={`/dashboard/orders/${order.id}`}
                        className="py-3.5 flex items-center justify-between gap-2 hover:bg-surface-raised/80 px-3 -mx-3 transition-colors rounded-xl cursor-pointer group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono text-xs font-semibold text-danger bg-danger-soft border border-danger/15 px-2 py-1 rounded-lg shrink-0">
                            {order.order_number}
                          </span>
                          <span className="font-body font-medium text-text-primary text-sm truncate">
                            {customerName}
                          </span>
                        </div>
                        <span className="text-xs font-mono font-semibold text-danger shrink-0">
                          {daysLate}d late
                        </span>
                      </Link>
                    );
                  })
                ) : (
                  <div className="py-8 px-4 text-center flex flex-col items-center justify-center gap-2">
                    <div className="w-11 h-11 rounded-2xl bg-success-soft text-success border border-success/20 flex items-center justify-center shadow-xs">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <p className="font-display font-semibold text-text-primary text-base mt-1">
                      Schedule Clear
                    </p>
                    <p className="text-xs text-text-secondary max-w-xs">
                      Zero overdue orders today. Every bench is clear and tracking on time.
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Floor Shortcuts Bento Card */}
          <Card>
            <CardHeader className="pb-3 border-b border-border/80">
              <CardTitle className="text-base font-display">
                Quick Floor Shortcuts
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3 space-y-1.5">
              {quickActions.map((act) => (
                <Link
                  key={act.href}
                  href={act.href}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-surface-raised border border-transparent hover:border-border/80 transition-all group active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-surface-raised border border-border/80 text-text-secondary group-hover:text-primary group-hover:border-primary/25 flex items-center justify-center shrink-0 transition-colors">
                      <act.icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-text-primary truncate">
                        {act.title}
                      </p>
                      <p className="text-xs text-text-muted truncate">{act.desc}</p>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-text-muted group-hover:text-primary shrink-0 transition-colors" />
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
