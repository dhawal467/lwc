"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import LogsTable, { type AuditLogEntry } from "./LogsTable";

interface QueueItem {
  id: string;
  order_id: string;
  event_type: string;
  status: string;
  retry_count: number;
  max_retries: number;
  scheduled_for: string;
  created_at: string;
  payload?: { order_number?: string; item_name?: string };
}

export function LogsConsoleTabs({ logs }: { logs: AuditLogEntry[] }) {
  const [activeTab, setActiveTab] = useState<"audit" | "notifications">("audit");
  const queryClient = useQueryClient();

  const { data: notifData, isLoading: notifLoading } = useQuery<{
    queue: QueueItem[];
  }>({
    queryKey: ["admin-notifications"],
    queryFn: async () => {
      const res = await fetch("/api/admin/notifications");
      if (!res.ok) throw new Error("Failed to load notification delivery queue");
      return res.json();
    },
    enabled: activeTab === "notifications",
  });

  const retryMutation = useMutation({
    mutationFn: async (queueId: string) => {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queueId }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Retry failed");
      }
      return res.json();
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin-notifications"] });
      if (res.sent > 0) {
        toast.success("Telegram notification delivered");
      } else {
        toast.error("Retry attempt failed; check Telegram credentials");
      }
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to retry");
    },
  });

  const queue = notifData?.queue ?? [];
  const pendingCount = queue.filter(
    (q) => q.status === "pending" || q.status === "dead_letter"
  ).length;

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-xl border border-border bg-surface p-1 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab("audit")}
          className={cn(
            "px-4 min-h-[40px] rounded-lg text-xs font-semibold transition-colors",
            activeTab === "audit"
              ? "bg-primary text-white"
              : "text-text-secondary hover:text-text-primary"
          )}
        >
          Database Audit
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("notifications")}
          className={cn(
            "px-4 min-h-[40px] rounded-lg text-xs font-semibold transition-colors flex items-center gap-2",
            activeTab === "notifications"
              ? "bg-primary text-white"
              : "text-text-secondary hover:text-text-primary"
          )}
        >
          <span>Notification Delivery</span>
          {pendingCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-black/25">
              {pendingCount}
            </span>
          )}
        </button>
      </div>

      {activeTab === "audit" ? (
        <LogsTable logs={logs} />
      ) : (
        <div className="bg-surface border border-border rounded-2xl overflow-hidden">
          {notifLoading ? (
            <div className="p-8 text-center text-sm text-text-muted animate-pulse">
              Loading Telegram delivery queue...
            </div>
          ) : queue.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-success mx-auto" />
              <p className="text-sm font-semibold text-text-primary">
                All Telegram alerts delivered cleanly
              </p>
              <p className="text-xs text-text-muted">
                No queued or dead-lettered notifications pending retry.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-surface-raised border-b border-border text-[11px] font-mono uppercase tracking-wider text-text-muted">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">Order / Target</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {queue.map((q) => (
                    <tr key={q.id} className="hover:bg-surface-raised/50">
                      <td className="px-4 py-3 font-mono text-xs text-text-muted whitespace-nowrap">
                        {new Date(q.created_at).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3 font-medium text-text-primary">
                        {q.event_type}
                      </td>
                      <td className="px-4 py-3 text-xs text-text-secondary">
                        {q.payload?.order_number
                          ? `#${q.payload.order_number}`
                          : q.order_id.slice(0, 8)}
                        {q.payload?.item_name ? ` · ${q.payload.item_name}` : ""}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={q.status === "sent" ? "default" : "secondary"}
                          className={cn(
                            "gap-1 font-mono text-[10px]",
                            q.status === "dead_letter" &&
                              "bg-danger-soft text-danger border border-danger/25"
                          )}
                        >
                          {q.status === "dead_letter" ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : q.status === "pending" ? (
                            <Clock className="w-3 h-3" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                          {q.status} ({q.retry_count}/{q.max_retries})
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {q.status === "pending" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={retryMutation.isPending}
                            onClick={() => retryMutation.mutate(q.id)}
                            className="gap-1.5"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Retry Now</span>
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
