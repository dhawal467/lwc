"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @next/next/no-img-element */

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { STAGE_COLORS } from "@/lib/design-constants";
import { Zap, Clock, ArrowRight, Printer, Ban, Calendar } from "lucide-react";
import { STAGE_CONFIG, StageKey } from "@/lib/fsm/tracks";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { triggerHaptic } from "@/lib/haptics";
import { CelebrationOverlay } from "@/components/ui/CelebrationOverlay";

interface KanbanCardProps {
  order: any;
}

export function KanbanCard({ order }: KanbanCardProps) {
  const queryClient = useQueryClient();
  const [showCelebration, setShowCelebration] = useState(false);
  const isItemCard = order.type === "item";

  const advanceMutation = useMutation({
    mutationFn: async () => {
      const endpoint = isItemCard
        ? `/api/order-items/${order.item_id}/advance`
        : `/api/orders/${order.id}/advance`;

      const res = await fetch(endpoint, { method: "POST" });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to advance stage");
      }
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["kanban"] });
      triggerHaptic(40);
      const nextStage = data?.stage || data?.current_stage;
      if (nextStage === "dispatch" || nextStage === "completed") {
        setShowCelebration(true);
        toast.success(`${order.order_number} is ready for dispatch.`);
      } else {
        toast.success(`Advanced ${order.order_number} to next stage.`);
      }
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    const check = () => setIsDark(document.documentElement.classList.contains("dark"));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const currentStage = order.currentStage;
  if (!currentStage) return null;

  const stageKey = currentStage.stage_key as StageKey;
  const requiresSanding = STAGE_CONFIG[stageKey]?.requiresSanding ?? false;
  const stageColor = STAGE_COLORS[stageKey] || {
    light: "#C45D2C",
    dark: "#E07A48",
    text: { light: "#111", dark: "#fff" },
  };

  const startedAt = currentStage.started_at
    ? new Date(currentStage.started_at).getTime()
    : Date.now();
  const ageInHours = (Date.now() - startedAt) / (1000 * 60 * 60);
  const isStalled = ageInHours > 48;

  const isPriority = order.priority;
  const isSandingDone = currentStage.sanding_complete;
  const isQcCheck = stageKey === "qc_check";
  const isBlocked = order.blocked;
  const showAdvance = !(requiresSanding && !isSandingDone) && !isQcCheck && !isBlocked;

  const stageColorValue = isDark ? stageColor.dark : stageColor.light;

  const handleAdvance = (e: React.MouseEvent) => {
    e.preventDefault();
    advanceMutation.mutate();
  };

  const detailHref = `/dashboard/orders/${order.id}`;
  const itemLabel = order.item_name || order.order_number;
  const quantity = order.quantity;
  const customerName = order.customers?.name || "Unknown Customer";
  const deliveryDate = order.delivery_date
    ? new Date(order.delivery_date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
    : "TBD";

  return (
    <>
      <Link
        href={detailHref}
        className={cn(
          "block relative overflow-hidden rounded-2xl aspect-[4/3] group cursor-pointer select-none transition-all duration-150 border active:scale-[0.99]",
          isBlocked
            ? "border-danger ring-2 ring-danger/40 shadow-lg"
            : "border-white/10 hover:border-white/25 hover:shadow-xl"
        )}
      >
        {/* Crisp Stage Accent Bar */}
        <div
          className="absolute top-0 inset-x-0 h-[3px] z-20 pointer-events-none"
          style={{ backgroundColor: isBlocked ? "#D93F34" : stageColorValue }}
        />
        {/* Background Visual */}
        {order.thumbnail_url ? (
          <img
            src={order.thumbnail_url}
            alt={`${order.order_number} thumbnail`}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            draggable={false}
          />
        ) : (
          <div className="absolute inset-0 bg-[#141418]">
            <div
              className="absolute inset-x-0 top-0 h-[3px]"
              style={{ backgroundColor: stageColorValue }}
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-5xl font-mono font-bold text-white/[0.05] tracking-tighter select-none">
                {order.order_number}
              </span>
            </div>
          </div>
        )}

        {/* Bottom Scrim (clean readability gradient strictly over image bottom half) */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

        {/* Blocked Overlay */}
        {isBlocked && (
          <div className="absolute inset-0 bg-red-950/55 backdrop-blur-[1px] z-[1] flex items-center justify-center p-3 pointer-events-none">
            <div className="bg-danger text-white px-2.5 py-1 rounded-lg shadow-lg flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider">
              <Ban className="w-3.5 h-3.5" />
              <span>{order.blocked_reason?.replace(/_/g, " ") || "BLOCKED"}</span>
            </div>
          </div>
        )}

        {/* Top Row: Order Code & Status Chips */}
        <div className="absolute top-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold text-white bg-black/65 backdrop-blur-md px-2 py-0.5 rounded-md border border-white/15">
            {order.order_number}
          </span>

          <div className="flex items-center gap-1">
            {isPriority && (
              <span
                className="bg-amber-500/90 text-black rounded-md w-6 h-6 flex items-center justify-center shadow-xs"
                title="High Priority"
              >
                <Zap className="w-3.5 h-3.5 fill-current" />
              </span>
            )}
            {isStalled && (
              <span
                className="bg-danger/90 text-white rounded-md w-6 h-6 flex items-center justify-center shadow-xs"
                title={`Stalled ${Math.floor(ageInHours / 24)}d`}
              >
                <Clock className="w-3.5 h-3.5" />
              </span>
            )}
            {isItemCard && order.item_id && (
              <button
                type="button"
                title="Print Work Order"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  window.open(`/print/items/${order.item_id}`, "_blank");
                }}
                className="opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 bg-black/70 backdrop-blur-md text-white rounded-lg w-8 h-8 flex items-center justify-center border border-white/15 hover:bg-white/20 transition-all"
                aria-label="Print Work Order"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Bottom Metadata & Advance CTA */}
        <div className="absolute bottom-0 left-0 right-0 p-3 text-white z-10 flex items-end justify-between gap-2">
          <div className="flex gap-2 min-w-0 items-end">
            <div
              className="w-6 h-6 rounded-lg bg-white/15 backdrop-blur-md text-white flex items-center justify-center font-mono font-bold text-[10px] shrink-0 border border-white/20 mb-0.5"
              title={`Owner: ${order.owner_name || "Unassigned"}`}
            >
              {order.owner_name?.charAt(0) || "U"}
            </div>
            <div className="flex flex-col gap-0.5 min-w-0">
              <p className="font-display font-semibold text-sm leading-tight truncate text-white">
                {quantity && quantity > 1 ? (
                  <>
                    {itemLabel} <span className="font-mono font-normal text-white/65">x{quantity}</span>
                  </>
                ) : (
                  itemLabel
                )}
              </p>

              <p className="text-xs text-white/75 truncate leading-tight">{customerName}</p>

              <p className="text-[10px] font-mono text-white/60 leading-tight mt-0.5 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-white/50" />
                <span>{deliveryDate}</span>
              </p>
            </div>
          </div>

          {showAdvance && (
            <button
              type="button"
              onClick={handleAdvance}
              disabled={advanceMutation.isPending}
              title="Quick Advance Stage"
              aria-label="Advance Stage"
              className="shrink-0 flex items-center justify-center w-11 h-11 bg-white/15 hover:bg-primary active:scale-95 backdrop-blur-md rounded-xl transition-all border border-white/25 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            >
              {advanceMutation.isPending ? (
                <span className="text-[10px] font-mono font-bold text-white animate-pulse">...</span>
              ) : (
                <ArrowRight className="w-4 h-4 text-white" />
              )}
            </button>
          )}
        </div>
      </Link>

      <CelebrationOverlay
        show={showCelebration}
        title={`${order.order_number} Ready for Dispatch`}
        subtitle="All production stages cleared."
        onDone={() => setShowCelebration(false)}
      />
    </>
  );
}
