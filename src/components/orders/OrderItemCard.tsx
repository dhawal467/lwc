"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { OrderItem, OrderStage } from "../../../types";
import { StatusBadge } from "@/components/shared/Badges";
import { ItemStageTimeline } from "./ItemStageTimeline";
import { STAGE_CONFIG } from "@/lib/fsm/tracks";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  MoreVertical,
  Play,
  Pause,
  Check,
  X,
  Trash2,
  ImagePlus,
  Camera,
  Printer,
  Ban,
  ArrowRight,
  RotateCcw,
  Truck,
  Package,
  User,
  Wrench,
  Banknote,
  Settings,
  HelpCircle,
} from "lucide-react";
import {
  useConfirmOrderItem,
  useAdvanceOrderItem,
  useHoldOrderItem,
  useDeleteOrderItem,
  useDemoteOrderItem,
} from "@/hooks/useOrderItems";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { compressAndUpload } from "@/lib/upload";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { triggerHaptic } from "@/lib/haptics";

const BLOCK_REASONS = {
  material_pending: { label: "Material Pending", Icon: Package },
  customer_approval: { label: "Customer Approval", Icon: User },
  worker_unavailable: { label: "Worker Unavailable", Icon: Wrench },
  payment_pending: { label: "Payment Pending", Icon: Banknote },
  machine_issue: { label: "Machine Issue", Icon: Settings },
  other: { label: "Other", Icon: HelpCircle },
};

interface OrderItemCardProps {
  item: OrderItem & { order_stages: OrderStage[] };
  orderId: string;
}

export function OrderItemCard({ item, orderId }: OrderItemCardProps) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);

  const [showBlockForm, setShowBlockForm] = useState(false);
  const [blockReason, setBlockReason] = useState<keyof typeof BLOCK_REASONS | "">("");
  const [blockNote, setBlockNote] = useState("");
  const [isBlocking, setIsBlocking] = useState(false);
  const [isUnblocking, setIsUnblocking] = useState(false);
  const [isThrottled, setIsThrottled] = useState(false);

  const { mutate: confirmItem, isPending: confirming, error: confirmError } = useConfirmOrderItem(orderId);
  const { mutate: advanceItem, isPending: advancing, error: advanceError } = useAdvanceOrderItem(orderId);
  const { mutate: holdItem, isPending: holding, error: holdError } = useHoldOrderItem(orderId);
  const { mutate: deleteItem, isPending: deleting, error: deleteError } = useDeleteOrderItem(orderId);
  const { mutate: demoteItem, isPending: demoting } = useDemoteOrderItem(orderId);

  const currentStage = item.order_stages?.find((s: OrderStage) => s.status === "in_progress");
  const stageKey = currentStage?.stage_key as keyof typeof STAGE_CONFIG;
  const requiresSanding = stageKey && STAGE_CONFIG[stageKey]?.requiresSanding;

  const handleAdvanceDebounced = () => {
    if (isThrottled || advancing) return;
    setIsThrottled(true);
    triggerHaptic(40);
    advanceItem(item.id, {
      onSettled: () => {
        setTimeout(() => setIsThrottled(false), 600);
      },
    });
  };

  const toggleSanding = useMutation({
    mutationFn: async (checked: boolean) => {
      if (!currentStage) return;
      const res = await fetch(`/api/stages/${currentStage.id}/sanding`, {
        method: "PATCH",
        body: JSON.stringify({ sanding_complete: checked }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to update sanding");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["order-items", orderId] });
      queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      queryClient.invalidateQueries({ queryKey: ["kanban"] });
      router.refresh();
    },
  });

  const handleDelete = () => {
    deleteItem(item.id, {
      onSuccess: () => {
        setMenuOpen(false);
        setShowDeleteConfirm(false);
      },
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPhotoUploading(true);
    const supabase = createClient();

    try {
      if (item.photo_url) {
        try {
          const oldUrl = new URL(item.photo_url);
          const pathSegments = oldUrl.pathname.split("/design-files/");
          if (pathSegments.length > 1) {
            await supabase.storage.from("design-files").remove([pathSegments[1]]);
          }
        } catch (err) {
          console.warn("Failed to delete old photo", err);
        }
      }

      const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const storagePath = `items/${orderId}/${Date.now()}_${safeName}`;
      const newUrl = await compressAndUpload(file, storagePath, "design-files");

      await fetch(`/api/order-items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photo_url: newUrl }),
      });

      queryClient.invalidateQueries({ queryKey: ["order-items", orderId] });
      queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      router.refresh();
      toast.success("Item photo updated");
    } catch (error) {
      console.error("Photo upload failed", error);
      toast.error("Failed to upload photo");
    } finally {
      setPhotoUploading(false);
    }
  };

  const handlePhotoRemove = async () => {
    if (!item.photo_url) return;
    if (!window.confirm("Remove this photo?")) return;

    setPhotoUploading(true);
    const supabase = createClient();

    try {
      try {
        const oldUrl = new URL(item.photo_url);
        const pathSegments = oldUrl.pathname.split("/design-files/");
        if (pathSegments.length > 1) {
          await supabase.storage.from("design-files").remove([pathSegments[1]]);
        }
      } catch (err) {
        console.warn("Failed to delete old photo", err);
      }

      await fetch(`/api/order-items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photo_url: null }),
      });

      queryClient.invalidateQueries({ queryKey: ["order-items", orderId] });
      queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      router.refresh();
      toast.success("Photo removed");
    } catch (error) {
      console.error("Photo remove failed", error);
      toast.error("Failed to remove photo");
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleBlock = async () => {
    if (!blockReason) {
      toast.error("Please select a block reason");
      return;
    }
    setIsBlocking(true);
    try {
      const res = await fetch(`/api/order-items/${item.id}/block`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: blockReason, note: blockNote }),
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || (await res.text()));
      }
      queryClient.invalidateQueries({ queryKey: ["order-items", orderId] });
      queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      queryClient.invalidateQueries({ queryKey: ["order-events", orderId] });
      queryClient.invalidateQueries({ queryKey: ["kanban"] });
      setShowBlockForm(false);
      setBlockReason("");
      setBlockNote("");
      triggerHaptic([40, 40]);
      toast.success("Item marked as blocked");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to block item");
    } finally {
      setIsBlocking(false);
    }
  };

  const handleUnblock = async () => {
    setIsUnblocking(true);
    try {
      const res = await fetch(`/api/order-items/${item.id}/unblock`, {
        method: "PATCH",
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || (await res.text()));
      }
      queryClient.invalidateQueries({ queryKey: ["order-items", orderId] });
      queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      queryClient.invalidateQueries({ queryKey: ["order-events", orderId] });
      queryClient.invalidateQueries({ queryKey: ["kanban"] });
      triggerHaptic([50, 80]);
      toast.success("Block cleared. Item returned to production.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to unblock item");
    } finally {
      setIsUnblocking(false);
    }
  };

  const getBlockedDuration = (blockedAt?: string | null) => {
    if (!blockedAt) return "0h";
    const diffMs = Date.now() - new Date(blockedAt).getTime();
    return `${Math.floor(diffMs / (1000 * 60 * 60))}h`;
  };

  return (
    <div
      className={cn(
        "bg-surface border rounded-2xl surface-bevel overflow-hidden transition-all",
        item.blocked ? "border-danger/60 ring-1 ring-danger/25" : "border-border/90"
      )}
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-border/80 bg-surface-raised/50">
        <div className="flex items-center gap-3 min-w-0 flex-wrap">
          {item.photo_url ? (
            <div className="relative group w-11 h-11 shrink-0">
              <img
                src={item.photo_url}
                alt={item.name}
                className="w-11 h-11 rounded-xl object-cover border border-border"
              />
              {photoUploading ? (
                <div className="absolute inset-0 bg-black/50 rounded-xl flex items-center justify-center">
                  <Loader2 className="w-4 h-4 text-white animate-spin" />
                </div>
              ) : (
                <div className="absolute inset-0 bg-black/65 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
                  <label className="cursor-pointer text-white hover:text-primary">
                    <input type="file" className="hidden" accept="image/*" onChange={handlePhotoUpload} />
                    <Camera size={14} />
                  </label>
                  <button onClick={handlePhotoRemove} className="text-white hover:text-danger">
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <label className="w-11 h-11 shrink-0 flex items-center justify-center border border-dashed border-border rounded-xl bg-surface cursor-pointer hover:border-primary/50 hover:bg-primary-soft/30 transition-colors text-text-muted hover:text-primary">
              <input
                type="file"
                className="hidden"
                accept="image/*"
                onChange={handlePhotoUpload}
                disabled={photoUploading}
              />
              {photoUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus size={16} />}
            </label>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display font-semibold text-text-primary text-base truncate">
                {item.name}
              </h3>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-surface border border-border text-text-secondary">
                Track {item.track}
              </span>
              <StatusBadge status={item.status} />
            </div>
          </div>

          {item.blocked && (
            <div className="inline-flex items-center gap-1.5 bg-danger text-white px-2.5 py-0.5 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider">
              <Ban className="w-3 h-3" />
              <span>
                {BLOCK_REASONS[item.blocked_reason as keyof typeof BLOCK_REASONS]?.label ||
                  item.blocked_reason}
              </span>
              <span className="opacity-75">{getBlockedDuration(item.blocked_at)}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            title="Print Work Order"
            onClick={() => window.open(`/print/items/${item.id}`, "_blank")}
            className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-surface border border-transparent hover:border-border text-text-muted hover:text-primary transition-all"
            aria-label="Print work order"
          >
            <Printer size={16} />
          </button>

          <div className="relative">
            <button
              onClick={() => {
                setMenuOpen(!menuOpen);
                setShowDeleteConfirm(false);
              }}
              className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-surface border border-transparent hover:border-border text-text-muted hover:text-text-primary transition-all"
              aria-label="Item options"
            >
              <MoreVertical size={16} />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-52 bg-surface border border-border rounded-xl shadow-xl z-20 py-1.5 divide-y divide-border/60">
                  {!showDeleteConfirm ? (
                    <>
                      {item.status === "in_production" && !item.blocked && (
                        <div className="py-1">
                          <button
                            onClick={() => {
                              setMenuOpen(false);
                              holdItem(item.id);
                            }}
                            disabled={holding}
                            className="w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-surface-raised text-text-primary flex items-center gap-2"
                          >
                            <Pause size={14} className="text-text-muted" />
                            Put on Hold
                          </button>
                          {currentStage?.stage_key !==
                            (item.track === "A" ? "carpentry" : "frame_making") && (
                            <button
                              onClick={() => {
                                setMenuOpen(false);
                                if (window.confirm("Demote to previous stage?")) {
                                  demoteItem(item.id);
                                }
                              }}
                              disabled={demoting}
                              className="w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-surface-raised text-text-primary flex items-center gap-2"
                            >
                              <RotateCcw size={14} className="text-text-muted" />
                              Demote Stage
                            </button>
                          )}
                        </div>
                      )}
                      <div className="py-1">
                        <button
                          onClick={() => setShowDeleteConfirm(true)}
                          className="w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-danger-soft text-danger flex items-center gap-2"
                        >
                          <Trash2 size={14} />
                          Delete Item
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="px-3.5 py-2.5 space-y-2">
                      <p className="text-xs text-text-secondary font-medium">Delete this item?</p>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={handleDelete}
                          disabled={deleting}
                          className="flex-1 h-8 text-xs"
                        >
                          {deleting ? "..." : "Delete"}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setShowDeleteConfirm(false)}
                          className="flex-1 h-8 text-xs"
                        >
                          Cancel
                        </Button>
                      </div>
                      {deleteError && (
                        <p className="text-[10px] text-danger mt-1">{deleteError.message}</p>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Description & Stage Timeline */}
      <div className="p-4 sm:p-5 space-y-4">
        {item.description && (
          <p className="text-sm text-text-secondary bg-surface-raised/60 p-3 rounded-xl border border-border/70">
            {item.description}
          </p>
        )}

        {item.order_stages && item.order_stages.length > 0 ? (
          <ItemStageTimeline stages={item.order_stages} />
        ) : (
          <div className="text-xs font-mono text-text-muted py-2">
            Stages will initialize when you start production.
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="px-4 py-3.5 border-t border-border/80 bg-surface-raised/40 flex flex-wrap items-center gap-2.5">
        {item.status === "confirmed" && (
          <div className="w-full">
            <Button
              size="default"
              onClick={() => confirmItem(item.id)}
              disabled={confirming}
              className="gap-2 min-h-[44px]"
            >
              {confirming ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              <span>Start Production</span>
            </Button>
            {confirmError && (
              <p className="text-xs text-danger mt-1">{(confirmError as Error).message}</p>
            )}
          </div>
        )}

        {item.status === "in_production" && !item.blocked && (
          <div className="w-full flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              {requiresSanding && (
                <label
                  className={cn(
                    "flex items-center gap-2 min-h-[44px] sm:min-h-[48px] px-3.5 rounded-xl border text-xs sm:text-sm font-medium cursor-pointer transition-all select-none",
                    currentStage?.sanding_complete
                      ? "bg-success-soft border-success/35 text-success"
                      : "bg-warning-soft border-warning/35 text-text-primary hover:opacity-90"
                  )}
                >
                  <input
                    type="checkbox"
                    className="w-4 h-4 text-primary rounded"
                    checked={currentStage?.sanding_complete || false}
                    onChange={(e) => toggleSanding.mutate(e.target.checked)}
                    disabled={toggleSanding.isPending}
                  />
                  <span>
                    {currentStage?.sanding_complete ? "Sanding Verified" : "Mark Sanding Done"}
                  </span>
                </label>
              )}

              {currentStage?.stage_key === "qc_check" ? (
                <Link
                  href={`/dashboard/orders/${orderId}/qc?stageId=${currentStage.id}&itemId=${item.id}`}
                  className="inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all bg-success hover:opacity-90 text-white min-h-[44px] sm:min-h-[48px] px-5 shadow-xs active:scale-[0.98]"
                >
                  <Check className="w-4 h-4" />
                  <span>Run QC Check</span>
                </Link>
              ) : (
                <Button
                  size="default"
                  onClick={handleAdvanceDebounced}
                  disabled={advancing || isThrottled || (requiresSanding && !currentStage?.sanding_complete)}
                  className="min-h-[44px] sm:min-h-[48px] px-5 gap-2"
                >
                  {(advancing || isThrottled) && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Advance Stage</span>
                  {!(advancing || isThrottled) && <ArrowRight className="w-4 h-4" />}
                </Button>
              )}

              <Button
                size="default"
                variant="secondary"
                onClick={() => setShowBlockForm(!showBlockForm)}
                className="min-h-[44px] sm:min-h-[48px] px-3.5 text-danger border-danger/30 hover:bg-danger-soft text-xs sm:text-sm ml-auto gap-1.5"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Block</span>
              </Button>
            </div>

            {(advanceError || holdError || toggleSanding.error) && (
              <p className="text-xs text-danger">
                {((advanceError || holdError || toggleSanding.error) as Error).message}
              </p>
            )}
          </div>
        )}

        {showBlockForm && !item.blocked && item.status === "in_production" && (
          <div className="w-full mt-2 p-4 bg-danger-soft/30 border border-danger/25 rounded-2xl space-y-3">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-danger">
              Select Block Reason
            </h4>
            <div className="flex flex-wrap gap-2">
              {Object.entries(BLOCK_REASONS).map(([key, { label, Icon }]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBlockReason(key as keyof typeof BLOCK_REASONS)}
                  className={cn(
                    "text-xs px-3 py-2 min-h-[38px] rounded-xl border flex items-center gap-1.5 transition-all active:scale-[0.98]",
                    blockReason === key
                      ? "bg-danger text-white border-danger font-semibold"
                      : "bg-surface text-text-secondary border-border hover:border-danger/50"
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <textarea
              className="w-full text-base sm:text-sm p-3 border border-border rounded-xl bg-surface focus:outline-none focus:border-danger/50"
              placeholder="Optional floor notes..."
              value={blockNote}
              onChange={(e) => setBlockNote(e.target.value)}
              rows={2}
            />
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setShowBlockForm(false);
                  setBlockReason("");
                  setBlockNote("");
                }}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={handleBlock}
                disabled={isBlocking || !blockReason}
              >
                {isBlocking ? "Saving..." : "Confirm Block"}
              </Button>
            </div>
          </div>
        )}

        {item.blocked && (
          <div className="w-full flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs text-danger font-semibold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-danger animate-pulse" />
              Blocked:{" "}
              {BLOCK_REASONS[item.blocked_reason as keyof typeof BLOCK_REASONS]?.label ||
                item.blocked_reason}
            </span>
            <Button
              size="default"
              onClick={handleUnblock}
              disabled={isUnblocking}
              className="min-h-[44px] px-5 bg-success hover:opacity-90 text-white font-semibold gap-1.5"
            >
              {isUnblocking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              <span>Resolve Block</span>
            </Button>
          </div>
        )}

        {item.status === "on_hold" && (
          <div className="w-full flex items-center justify-between gap-2">
            <span className="text-xs font-mono text-warning font-semibold">Item paused on hold</span>
            <Button
              size="default"
              variant="secondary"
              onClick={() => holdItem(item.id)}
              disabled={holding}
              className="min-h-[44px] bg-warning-soft text-text-primary border-warning/30 font-medium gap-1.5"
            >
              {holding ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              <span>Resume Production</span>
            </Button>
          </div>
        )}

        {item.status === "dispatched" && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-mono font-semibold bg-success-soft text-success border border-success/25">
            <Truck className="w-3.5 h-3.5" />
            <span>Dispatched</span>
          </div>
        )}

        {item.status === "completed" && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-mono font-semibold bg-success-soft text-success border border-success/25">
            <Check className="w-3.5 h-3.5" strokeWidth={3} />
            <span>Completed</span>
          </div>
        )}

        {item.status === "cancelled" && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-mono font-semibold bg-danger-soft text-danger border border-danger/25">
            <X className="w-3.5 h-3.5" strokeWidth={3} />
            <span>Cancelled</span>
          </div>
        )}
      </div>
    </div>
  );
}
