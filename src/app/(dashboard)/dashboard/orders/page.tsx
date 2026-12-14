"use client";

export const dynamic = 'force-dynamic';

import { useState, useEffect } from "react";
import Link from "next/link";
import { useOrders, useDeleteOrder } from "@/hooks/useOrders";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StatusBadge, StageBadge } from "@/components/shared/Badges";
import { Search, Plus, Zap, CalendarClock, Trash2, Trash, BadgeDollarSign, Archive } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "draft", label: "Draft" },
  { value: "confirmed", label: "Confirmed" },
  { value: "in_production", label: "In Production" },
  { value: "on_hold", label: "On Hold" },
  { value: "qc_passed", label: "QC Passed" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const SKELETON_WIDTHS = ["64%", "78%", "58%", "84%", "72%", "62%", "52%"];

// Row-level Skeleton for the loading state
function SkeletonRow() {
  return (
    <tr>
      {SKELETON_WIDTHS.map((width, i) => (
        <td key={i} className="px-6 py-4">
          <div className="h-4 bg-border/50 rounded animate-pulse" style={{ width }} />
        </td>
      ))}
    </tr>
  );
}

function SkeletonCard() {
  return (
    <Card className="border border-border">
      <CardContent className="p-4 space-y-3 animate-pulse">
        <div className="flex justify-between">
          <div className="h-4 w-24 bg-border/50 rounded" />
          <div className="h-5 w-20 bg-border/50 rounded-full" />
        </div>
        <div className="h-4 w-36 bg-border/50 rounded" />
        <div className="h-3 w-28 bg-border/50 rounded" />
      </CardContent>
    </Card>
  );
}

export default function OrdersPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityOnly, setPriorityOnly] = useState(false);
  const [hasBalanceOnly, setHasBalanceOnly] = useState(false);

  const { data: orders, isLoading, isError } = useOrders({
    status: statusFilter === "all" ? undefined : statusFilter,
  });
  const [isAdmin, setIsAdmin] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    async function checkRole() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase.from('users').select('role').eq('id', user.id).single();
        if (profile?.role === 'admin') setIsAdmin(true);
      }
    }
    checkRole();
  }, [supabase]);
  
  const deleteMutation = useDeleteOrder();

  const handleDelete = (orderId: string) => {
    if (window.confirm("Move this order to the Recycle Bin?")) {
      deleteMutation.mutate(orderId, {
        onSuccess: () => alert("Order moved to Recycle Bin"),
        onError: (err) => alert(err.message),
      });
    }
  };

  const filtered = orders?.filter((o) => {
    const customerName = o.customers?.name ?? "";
    const matchSearch =
      !search ||
      o.order_number.toLowerCase().includes(search.toLowerCase()) ||
      customerName.toLowerCase().includes(search.toLowerCase());
    const matchPriority = !priorityOnly || o.priority;
    const totalPaid = o.payment_ledger?.reduce((acc, p) => acc + Number(p.amount), 0) || 0;
    const balanceDue = (o.quoted_amount || 0) - totalPaid;
    const matchBalance = !hasBalanceOnly || balanceDue > 0;
    return matchSearch && matchPriority && matchBalance;
  }) ?? [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
            Orders &amp; Job Cards
          </h1>
          <p className="text-sm text-text-secondary font-body">
            {orders ? `${filtered.length} active ${filtered.length === 1 ? "job" : "jobs"} · ` : ""}Track live production stages, priorities, and delivery dates.
          </p>
        </div>
        <div className="flex w-full sm:w-auto items-center gap-2 flex-wrap">
          {isAdmin && (
            <Link href="/dashboard/orders/recycle-bin" className="flex-1 sm:flex-none">
              <Button variant="secondary" size="sm" className="w-full sm:w-auto gap-1.5 whitespace-nowrap">
                <Trash className="w-3.5 h-3.5" />
                <span>Recycle Bin</span>
              </Button>
            </Link>
          )}
          <Link href="/dashboard/orders/completed" className="flex-1 sm:flex-none">
            <Button variant="secondary" size="sm" className="w-full sm:w-auto gap-1.5 whitespace-nowrap">
              <Archive className="w-3.5 h-3.5" />
              <span>Archive</span>
            </Button>
          </Link>
          <Link href="/dashboard/orders/new" className="w-full sm:w-auto">
            <Button variant="default" size="sm" className="w-full sm:w-auto gap-1.5 whitespace-nowrap">
              <Plus className="w-3.5 h-3.5" />
              <span>New Order</span>
            </Button>
          </Link>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
          <Input
            type="text"
            placeholder="Search by order # or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="h-10 w-full sm:w-auto sm:min-w-[160px] rounded-xl border border-border bg-surface px-3 py-2 text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            onClick={() => setPriorityOnly(!priorityOnly)}
            aria-label="Filter high priority orders"
            className={`h-10 px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-[0.98] ${
              priorityOnly
                ? "bg-warning text-text-primary border-warning/80 shadow-xs"
                : "bg-surface text-text-secondary border-border hover:border-warning/50"
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Priority</span>
          </button>
          <button
            onClick={() => setHasBalanceOnly(!hasBalanceOnly)}
            aria-label="Filter unpaid orders"
            className={`h-10 px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-[0.98] ${
              hasBalanceOnly
                ? "bg-amber-100 text-amber-800 border-amber-200 dark:bg-warning-soft dark:text-warning dark:border-warning/30 shadow-xs"
                : "bg-surface text-text-secondary border-border hover:border-warning/50"
            }`}
          >
            <BadgeDollarSign className="w-3.5 h-3.5" />
            <span>Unpaid</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {isError && (
        <Card className="border-danger/20 bg-danger-soft">
          <CardContent className="py-6 text-center text-danger font-medium">
            Failed to load orders. Please try refreshing.
          </CardContent>
        </Card>
      )}

      {/* Desktop Table */}
      <div className="hidden md:block rounded-2xl border border-border/90 overflow-x-auto bg-surface surface-bevel">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-raised text-[11px] font-mono">
              <th className="text-left px-3.5 py-3 font-semibold text-text-secondary uppercase tracking-wider">Order #</th>
              <th className="text-left px-3 py-3 font-semibold text-text-secondary uppercase tracking-wider">Owner</th>
              <th className="text-left px-3.5 py-3 font-semibold text-text-secondary uppercase tracking-wider">Customer</th>
              <th className="text-left px-3 py-3 font-semibold text-text-secondary uppercase tracking-wider">Items</th>
              <th className="text-left px-3 py-3 font-semibold text-text-secondary uppercase tracking-wider hidden lg:table-cell">Stage</th>
              <th className="text-left px-3 py-3 font-semibold text-text-secondary uppercase tracking-wider">Status</th>
              <th className="text-left px-3 py-3 font-semibold text-text-secondary uppercase tracking-wider hidden xl:table-cell">Delivery</th>
              <th className="px-3 py-3 text-center font-semibold text-text-secondary uppercase tracking-wider">Priority</th>
              <th className="px-3 py-3 text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              <>
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
              </>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-6 py-16 text-center">
                  <p className="font-medium text-text-secondary">
                    {search || statusFilter !== "all" || priorityOnly
                      ? "No orders match the current filters."
                      : "No orders yet. Create your first one!"}
                  </p>
                </td>
              </tr>
            ) : (
              filtered.map((order) => (
                <tr
                  key={order.id}
                  className="hover:bg-surface-raised transition-colors group"
                >
                  <td className="px-3.5 py-3.5 whitespace-nowrap">
                    <Link
                      href={`/dashboard/orders/${order.id}`}
                      className="flex items-center gap-2 w-full h-full"
                    >
                      <span className="font-mono text-xs font-semibold text-primary bg-primary-soft px-2.5 py-1 rounded-lg group-hover:bg-primary group-hover:text-white transition-colors whitespace-nowrap">
                        {order.order_number}
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-3.5">
                    <div 
                      className="w-7 h-7 rounded-lg bg-primary-soft text-primary flex items-center justify-center font-mono font-bold text-[10px] border border-primary/15 shadow-xs"
                      title={`Owner: ${order.owner?.full_name || "Unassigned"}`}
                    >
                      {order.owner?.full_name?.charAt(0) || "U"}
                    </div>
                  </td>
                  <td className="px-3.5 py-3.5 font-medium text-text-primary">
                    <Link href={`/dashboard/orders/${order.id}`} className="block w-full">
                      {order.customers?.name ?? "—"}
                    </Link>
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-surface-raised text-text-secondary border border-border whitespace-nowrap">
                      {order.order_items?.length 
                        ? `${order.order_items.length} ${order.order_items.length === 1 ? "item" : "items"}` 
                        : order.track ? `Track ${order.track}` : "—"}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 hidden lg:table-cell whitespace-nowrap">
                    {order.track === null ? (
                      <div className="flex flex-wrap gap-1">
                        {order.order_items?.slice(0, 2).map((item) => (
                          <StageBadge key={item.id} stageKey={item.current_stage_key || 'draft'} />
                        ))}
                        {order.order_items && order.order_items.length > 2 && (
                          <span className="text-[10px] font-mono text-text-muted">+{order.order_items.length - 2}</span>
                        )}
                      </div>
                    ) : order.current_stage_key ? (
                      <StageBadge stageKey={order.current_stage_key} />
                    ) : (
                      <span className="text-text-muted text-xs">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    <StatusBadge status={order.status} />
                  </td>
                  <td className="px-3 py-3.5 hidden xl:table-cell whitespace-nowrap font-mono text-xs">
                    {order.delivery_date ? (
                      <div className="flex items-center gap-1.5 text-xs text-text-secondary">
                        <CalendarClock className="w-3.5 h-3.5 text-text-muted" />
                        {new Date(order.delivery_date).toLocaleDateString("en-IN", {
                          day: "numeric", month: "short", year: "numeric",
                        })}
                      </div>
                    ) : (
                      <span className="text-text-muted text-xs">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    {order.priority && (
                      <Zap className="w-4 h-4 text-warning inline-block" fill="currentColor" />
                    )}
                  </td>
                  <td className="px-3 py-3.5 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete order ${order.order_number}`}
                      className="h-8 w-8 p-0 text-text-muted hover:text-danger hover:bg-danger-soft"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleDelete(order.id);
                      }}
                      disabled={deleteMutation.isPending && deleteMutation.variables === order.id}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Swipe Cards */}
      <div className="md:hidden space-y-3">
        {isLoading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : filtered.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center">
              <p className="font-medium text-text-secondary">No orders found.</p>
            </CardContent>
          </Card>
        ) : (
          filtered.map((order) => (
            <Link
              key={order.id}
              href={`/dashboard/orders/${order.id}`}
              className="block"
            >
              <Card className="border border-border bg-surface shadow-sm hover:shadow-pop transition-all active:scale-[0.99] cursor-pointer">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold text-primary bg-primary-soft px-2 py-1 rounded-lg">
                          {order.order_number}
                        </span>
                        <div 
                          className="w-5 h-5 rounded-md bg-primary-soft text-primary flex items-center justify-center font-mono font-bold text-[9px] border border-primary/15 shadow-xs"
                          title={`Owner: ${order.owner?.full_name || "Unassigned"}`}
                        >
                          {order.owner?.full_name?.charAt(0) || "U"}
                        </div>
                        {order.priority && (
                          <Zap className="w-3.5 h-3.5 text-warning flex-shrink-0" fill="currentColor" />
                        )}
                      </div>
                      <p className="font-medium text-text-primary text-sm truncate">
                        {order.customers?.name ?? "Unknown Customer"}
                      </p>
                      {order.track === null ? (
                        <div className="flex flex-wrap gap-1">
                          {order.order_items?.slice(0, 2).map((item) => (
                            <StageBadge key={item.id} stageKey={item.current_stage_key || 'draft'} />
                          ))}
                        </div>
                      ) : order.current_stage_key && (
                        <StageBadge stageKey={order.current_stage_key} />
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete order ${order.order_number}`}
                        className="h-8 w-8 p-0 text-text-muted hover:text-danger hover:bg-danger-soft -mt-1 -mr-1"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDelete(order.id);
                        }}
                        disabled={deleteMutation.isPending && deleteMutation.variables === order.id}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                      <StatusBadge status={order.status} />
                      <span className="text-[10px] text-text-muted font-mono">
                        {order.order_items?.length 
                          ? `${order.order_items.length} ${order.order_items.length === 1 ? "item" : "items"}` 
                          : order.track ? `Track ${order.track}` : "—"}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
