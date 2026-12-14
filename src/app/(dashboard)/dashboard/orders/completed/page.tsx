"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useCompletedOrders } from "@/hooks/useOrders";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Loader2, PackageX, Calendar, ArrowRight } from "lucide-react";
import { StatusBadge } from "@/components/shared/Badges";
import { useDebounce } from "@/hooks/useDebounce";

export default function CompletedOrdersPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 500);

  const {
    data,
    isLoading,
    isError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useCompletedOrders(debouncedSearch);

  const orders = data?.pages.flatMap((page) => page.data) || [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
            Order Archive
          </h1>
          <p className="text-sm text-text-secondary">
            Completed and cancelled furniture orders stored for historical lookup.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted pointer-events-none" />
          <Input
            type="text"
            placeholder="Search order #..."
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Main Content */}
      <div className="bg-surface rounded-2xl border border-border/90 surface-bevel overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-text-secondary flex flex-col items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-primary mb-3" />
            <p className="text-sm">Loading historical orders...</p>
          </div>
        ) : isError ? (
          <div className="p-12 text-center text-danger flex flex-col items-center justify-center">
            <PackageX className="h-7 w-7 mb-3 opacity-60" />
            <p className="text-sm font-medium">Failed to load archived orders.</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="p-14 text-center flex flex-col items-center justify-center bg-surface-raised/40">
            <div className="bg-surface w-12 h-12 rounded-2xl flex items-center justify-center mb-3 border border-border">
              <Search className="h-5 w-5 text-text-muted" />
            </div>
            <h3 className="text-base font-display font-semibold text-text-primary mb-1">
              No archived orders
            </h3>
            <p className="text-xs text-text-secondary max-w-sm">
              {debouncedSearch
                ? "No completed or cancelled orders match your search."
                : "Completed and cancelled orders will appear here once closed."}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-[11px] font-mono text-text-secondary uppercase tracking-wider bg-surface-raised border-b border-border/80">
                  <tr>
                    <th scope="col" className="px-5 py-3.5 font-semibold">Order #</th>
                    <th scope="col" className="px-5 py-3.5 font-semibold">Customer</th>
                    <th scope="col" className="px-5 py-3.5 font-semibold">Status</th>
                    <th scope="col" className="px-5 py-3.5 font-semibold">Items</th>
                    <th scope="col" className="px-5 py-3.5 font-semibold">Created</th>
                    <th scope="col" className="px-5 py-3.5 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {orders.map((order) => {
                    const itemCount = order.order_items?.length || 0;
                    return (
                      <tr
                        key={order.id}
                        onClick={() => router.push(`/dashboard/orders/${order.id}`)}
                        className="hover:bg-surface-raised/70 transition-colors cursor-pointer group"
                      >
                        <td className="px-5 py-4 font-mono text-xs font-semibold text-primary">
                          {order.order_number}
                        </td>
                        <td className="px-5 py-4 text-text-primary font-medium">
                          {order.customers?.name || "Unknown"}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={order.status} />
                        </td>
                        <td className="px-5 py-4 font-mono text-xs text-text-secondary">
                          {itemCount} {itemCount === 1 ? "item" : "items"}
                        </td>
                        <td className="px-5 py-4 font-mono text-xs text-text-secondary">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-text-muted" />
                            {new Date(order.created_at).toLocaleDateString("en-IN", {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-primary group-hover:translate-x-0.5 transition-all inline-block" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-border/70">
              {orders.map((order) => {
                const itemCount = order.order_items?.length || 0;
                return (
                  <div
                    key={order.id}
                    onClick={() => router.push(`/dashboard/orders/${order.id}`)}
                    className="p-4 hover:bg-surface-raised transition-colors cursor-pointer space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-primary text-sm">
                        {order.order_number}
                      </span>
                      <StatusBadge status={order.status} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-text-secondary">
                      <span className="font-medium text-text-primary">
                        {order.customers?.name || "Unknown Customer"}
                      </span>
                      <span className="font-mono">
                        {itemCount} {itemCount === 1 ? "item" : "items"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {hasNextPage && (
              <div className="p-4 border-t border-border/80 flex justify-center">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                >
                  {isFetchingNextPage ? "Loading more..." : "Load More"}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
