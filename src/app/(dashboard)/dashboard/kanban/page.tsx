"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useKanban, type KanbanCard as KanbanCardData } from "@/hooks/useKanban";
import { STAGE_COLORS, STAGE_LABELS } from "@/lib/design-constants";
import { KanbanCard } from "@/components/kanban/KanbanCard";
import { KanbanSkeleton } from "@/components/kanban/KanbanSkeleton";
import { cn } from "@/lib/utils";
import { Columns, AlertOctagon, Layers, ArrowRight } from "lucide-react";

const STAGES = [
  "carpentry",
  "frame_making",
  "polish",
  "upholstery",
  "qc_check",
  "dispatch",
];

export default function KanbanPage() {
  const { data: groupedOrders, isLoading, isError, dataUpdatedAt } = useKanban();
  const [focusMode, setFocusMode] = useState<string>("all");
  const [showBlockedOnly, setShowBlockedOnly] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [isDark, setIsDark] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const columnRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    const check = () => setIsDark(document.documentElement.classList.contains("dark"));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (dataUpdatedAt) {
      setLastUpdated(
        new Date(dataUpdatedAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    }
  }, [dataUpdatedAt]);

  const scrollToColumn = useCallback((stage: string) => {
    const el = columnRefs.current.get(stage);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
    }
  }, []);

  const handlePillClick = useCallback(
    (stage: string) => {
      if (stage === "all") {
        setFocusMode("all");
        const first = columnRefs.current.get(STAGES[0]);
        if (first) {
          first.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
        }
      } else {
        setFocusMode(stage);
        scrollToColumn(stage);
      }
    },
    [scrollToColumn]
  );

  const totalBlocked = React.useMemo(() => {
    if (!groupedOrders) return 0;
    return Object.values(groupedOrders)
      .flat()
      .filter((o) => (o as KanbanCardData).blocked).length;
  }, [groupedOrders]);

  if (isLoading) {
    return (
      <div className="h-full flex flex-col pt-2 sm:pt-4 pb-2 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 shrink-0">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold tracking-tight text-text-primary flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-primary-soft border border-primary/15 text-primary flex items-center justify-center shrink-0">
              <Columns className="w-5 h-5" />
            </span>
            <span>Production Board</span>
          </h1>
        </div>
        <KanbanSkeleton />
      </div>
    );
  }

  if (isError || !groupedOrders) {
    return (
      <div className="p-8 text-center text-danger font-medium bg-surface border border-danger/20 rounded-2xl">
        Failed to load the Production Board.
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col pt-2 sm:pt-4 pb-2 overflow-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-4 shrink-0">
        <div className="space-y-1">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold tracking-tight text-text-primary leading-tight">
            Production Board
          </h1>
          <p className="text-sm text-text-secondary">
            Move pieces across all 6 stages or focus one station at a time.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => setShowBlockedOnly(!showBlockedOnly)}
            className={cn(
              "px-3.5 min-h-[38px] rounded-xl text-xs font-mono font-semibold uppercase tracking-wider flex items-center gap-1.5 transition-all border active:scale-[0.98]",
              showBlockedOnly
                ? "bg-danger text-white border-danger shadow-sm"
                : "bg-surface text-text-secondary border-border/90 hover:bg-surface-raised"
            )}
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            <span>{totalBlocked} Blocked</span>
          </button>

          {lastUpdated && (
            <span className="text-[11px] font-mono text-text-muted hidden sm:inline-block">
              Synced {lastUpdated}
            </span>
          )}
        </div>
      </div>

      {/* Stage Pill Bar */}
      <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-border/80 shrink-0">
        <div className="flex overflow-x-auto sm:overflow-visible sm:flex-wrap gap-2 hide-scrollbar">
          <button
            onClick={() => handlePillClick("all")}
            className={cn(
              "whitespace-nowrap px-3.5 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold transition-all active:scale-[0.98]",
              focusMode === "all"
                ? "bg-text-primary text-text-inverse shadow-xs"
                : "bg-surface border border-border/80 text-text-secondary hover:bg-surface-raised"
            )}
          >
            All Stages
          </button>

          {STAGES.map((stage) => {
            const stageOrders = showBlockedOnly
              ? (groupedOrders[stage] || []).filter((o) => (o as KanbanCardData).blocked)
              : groupedOrders[stage] || [];
            const count = stageOrders.length;
            const isActive = focusMode === stage;
            const color = STAGE_COLORS[stage] || {
              light: "#ccc",
              dark: "#999",
              text: { light: "#000", dark: "#000" },
            };
            const activeBg = isDark ? color.dark : color.light;
            const activeTextColor = isDark ? color.text.dark : color.text.light;

            return (
              <button
                key={stage}
                onClick={() => handlePillClick(stage)}
                className={cn(
                  "whitespace-nowrap px-3.5 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold transition-all active:scale-[0.98]",
                  isActive
                    ? "shadow-xs border border-transparent"
                    : "bg-surface border border-border/80 text-text-secondary hover:bg-surface-raised"
                )}
                style={isActive ? { backgroundColor: activeBg, color: activeTextColor } : {}}
              >
                {STAGE_LABELS[stage] || stage}{" "}
                <span className="font-mono opacity-80">({count})</span>
              </button>
            );
          })}
        </div>

        <span className="hidden xl:inline-flex items-center gap-1 text-[11px] font-mono text-text-muted shrink-0">
          <span>Scroll columns</span>
          <ArrowRight className="w-3 h-3" />
        </span>
      </div>

      {/* Horizontal Columns */}
      <div
        ref={boardRef}
        className="flex flex-1 overflow-x-auto gap-4 md:gap-5 pb-6 relative custom-scrollbar items-start snap-x snap-mandatory scroll-pl-0"
      >
        {STAGES.map((stage) => {
          const stageOrders = groupedOrders[stage] || [];
          const orders = showBlockedOnly
            ? stageOrders.filter((o) => (o as KanbanCardData).blocked)
            : stageOrders;
          const stageColor = STAGE_COLORS[stage] || {
            light: "#ccc",
            dark: "#999",
            text: { light: "#000", dark: "#000" },
          };

          const isFocused = focusMode === "all" || focusMode === stage;
          const headerAccent = isDark ? stageColor.dark : stageColor.light;

          return (
            <div
              key={stage}
              ref={(el) => {
                if (el) columnRefs.current.set(stage, el);
              }}
              className={cn(
                "flex-shrink-0 w-[82vw] max-w-[310px] md:w-72 md:max-w-none flex flex-col bg-surface/85 rounded-2xl overflow-hidden surface-bevel border border-border/90 max-h-full transition-all duration-200 snap-start",
                !isFocused && "opacity-40 scale-[0.98] pointer-events-none grayscale-[0.4]",
                focusMode === stage && "ring-2 ring-primary shadow-lg z-10 bg-surface"
              )}
            >
              {/* Linear Precision Column Header */}
              <div
                className="px-4 py-3 flex justify-between items-center sticky top-0 z-10 bg-surface-raised/90 backdrop-blur-md border-b border-border/80"
                style={{ borderTop: `3px solid ${headerAccent}` }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: headerAccent }}
                  />
                  <h3 className="font-display font-semibold text-xs md:text-sm tracking-tight text-text-primary">
                    {STAGE_LABELS[stage] || stage.replace("_", " ")}
                  </h3>
                </div>
                <span className="font-mono text-[11px] font-semibold bg-surface border border-border px-2 py-0.5 rounded-md text-text-secondary tabular-nums">
                  {orders.length}
                </span>
              </div>

              {/* Column Body */}
              <div className="flex-1 overflow-y-auto p-3 md:p-3.5 flex flex-col gap-3 custom-scrollbar">
                {orders.length > 0 ? (
                  orders.map((order: KanbanCardData) => (
                    <KanbanCard
                      key={`${order.type ?? "order"}-${order.item_id ?? order.id}`}
                      order={order}
                    />
                  ))
                ) : (
                  <div className="border border-dashed border-border/80 rounded-xl p-6 text-center flex flex-col items-center justify-center bg-surface-raised/40 my-2">
                    <Layers className="w-5 h-5 text-text-muted mb-2 opacity-60" />
                    <p className="text-text-secondary text-xs font-medium">
                      Station queue empty
                    </p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
