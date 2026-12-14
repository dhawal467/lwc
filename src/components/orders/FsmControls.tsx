"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STAGE_CONFIG, StageKey } from "@/lib/fsm/tracks";
import { useDeleteOrder } from "@/hooks/useOrders";
import { Trash2, Play, Pause, ArrowRight, Check, Cog } from "lucide-react";
import { toast } from "sonner";
import { CelebrationOverlay } from "@/components/ui/CelebrationOverlay";
import { triggerHaptic } from "@/lib/haptics";

interface FsmControlsProps {
  order: { id: string; status: string };
  currentStage?: { id: string; stage_key: string; sanding_complete?: boolean } | null;
}

export function FsmControls({ order, currentStage }: FsmControlsProps) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const deleteMutation = useDeleteOrder();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [isThrottled, setIsThrottled] = useState(false);

  const handleDelete = () => {
    deleteMutation.mutate(order.id, {
      onSuccess: () => {
        toast.success("Order moved to Recycle Bin");
        router.push("/dashboard/orders");
      },
      onError: (err) => toast.error(err.message || "Failed to delete order"),
    });
  };

  const stageKey = currentStage?.stage_key as StageKey | undefined;
  const requiresSanding = stageKey ? STAGE_CONFIG[stageKey]?.requiresSanding : false;

  const inProduction = order.status === "in_production";
  const onHold = order.status === "on_hold";
  const confirmed = order.status === "confirmed";

  const confirmMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/orders/${order.id}/confirm`, { method: "POST" });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to start production");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["order", order.id] });
      queryClient.invalidateQueries({ queryKey: ["kanban"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      router.refresh();
      toast.success("Production started.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const advanceMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/orders/${order.id}/advance`, { method: "POST" });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to advance stage");
      }
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["order", order.id] });
      queryClient.invalidateQueries({ queryKey: ["kanban"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      router.refresh();
      triggerHaptic(40);
      const nextStage = data?.stage || data?.current_stage;
      if (nextStage === "dispatch" || nextStage === "completed" || data?.status === "completed") {
        setShowCelebration(true);
        toast.success("Order completed and ready for dispatch.");
      } else {
        toast.success("Stage advanced.");
      }
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const handleAdvanceDebounced = () => {
    if (isThrottled || advanceMutation.isPending) return;
    setIsThrottled(true);
    triggerHaptic(40);
    advanceMutation.mutate(undefined, {
      onSettled: () => {
        setTimeout(() => setIsThrottled(false), 600);
      },
    });
  };

  const toggleHoldMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/orders/${order.id}/hold`, { method: "POST" });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to toggle hold status");
      }
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["order", order.id] });
      queryClient.invalidateQueries({ queryKey: ["kanban"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      router.refresh();
      toast.success(`Order status: ${data.status.replace("_", " ")}`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const sandingMutation = useMutation({
    mutationFn: async (sanding_complete: boolean) => {
      if (!currentStage) return;
      const res = await fetch(`/api/stages/${currentStage.id}/sanding`, {
        method: "PATCH",
        body: JSON.stringify({ sanding_complete }),
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to update sanding status");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["order", order.id] });
      queryClient.invalidateQueries({ queryKey: ["kanban"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      router.refresh();
      toast.success("Sanding status updated");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Card>
      <CardHeader className="border-b border-border/80 pb-3">
        <CardTitle className="text-base font-display flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-primary-soft border border-primary/15 text-primary flex items-center justify-center shrink-0">
            <Cog className="w-4 h-4" />
          </span>
          <span>Production Controls</span>
        </CardTitle>
      </CardHeader>

      <CardContent className="pt-5 space-y-4">
        {confirmed && (
          <Button
            onClick={() => confirmMutation.mutate()}
            disabled={confirmMutation.isPending}
            size="lg"
            className="w-full gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{confirmMutation.isPending ? "Starting..." : "Start Production"}</span>
          </Button>
        )}

        {inProduction && currentStage && (
          <div className="space-y-3">
            {requiresSanding && (
              <label className="flex items-center gap-3 p-3.5 rounded-xl bg-warning-soft/50 border border-warning/30 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={currentStage.sanding_complete || false}
                  onChange={(e) => sandingMutation.mutate(e.target.checked)}
                  disabled={sandingMutation.isPending}
                  className="w-4 h-4 text-primary rounded"
                />
                <span className="text-sm font-medium text-text-primary">
                  Mark sanding complete before advancing
                </span>
              </label>
            )}

            {currentStage.stage_key === "qc_check" ? (
              <Button
                onClick={() => router.push(`/dashboard/orders/${order.id}/qc`)}
                size="lg"
                className="w-full bg-success hover:opacity-90 text-white gap-2"
              >
                <Check className="w-4 h-4" />
                <span>Run QC Check</span>
              </Button>
            ) : (
              <Button
                onClick={handleAdvanceDebounced}
                disabled={
                  advanceMutation.isPending ||
                  isThrottled ||
                  (requiresSanding && !currentStage.sanding_complete)
                }
                size="lg"
                className="w-full gap-2"
              >
                <span>{advanceMutation.isPending || isThrottled ? "Advancing..." : "Advance Stage"}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            )}

            <Button
              variant="secondary"
              onClick={() => toggleHoldMutation.mutate()}
              disabled={toggleHoldMutation.isPending}
              className="w-full gap-2"
            >
              <Pause className="w-4 h-4" />
              <span>{toggleHoldMutation.isPending ? "Updating..." : "Put on Hold"}</span>
            </Button>
          </div>
        )}

        {onHold && (
          <Button
            onClick={() => toggleHoldMutation.mutate()}
            disabled={toggleHoldMutation.isPending}
            size="lg"
            className="w-full gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{toggleHoldMutation.isPending ? "Resuming..." : "Resume Production"}</span>
          </Button>
        )}

        <div className="pt-4 border-t border-border/80">
          {showDeleteConfirm ? (
            <div className="p-3 bg-danger-soft/40 border border-danger/30 rounded-xl space-y-2.5">
              <p className="text-xs font-medium text-danger text-center">
                Move this order to the Recycle Bin?
              </p>
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  className="flex-1"
                  onClick={handleDelete}
                  disabled={deleteMutation.isPending}
                >
                  {deleteMutation.isPending ? "Moving..." : "Yes, Delete"}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={deleteMutation.isPending}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="ghost"
              className="w-full text-danger hover:text-danger hover:bg-danger-soft gap-2"
              onClick={() => setShowDeleteConfirm(true)}
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete Order</span>
            </Button>
          )}
        </div>
      </CardContent>

      <CelebrationOverlay
        show={showCelebration}
        title="Ready for Dispatch"
        subtitle="All production stages cleared."
        onDone={() => setShowCelebration(false)}
      />
    </Card>
  );
}
