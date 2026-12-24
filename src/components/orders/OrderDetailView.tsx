"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useState, useEffect } from "react";
import { FsmControls } from "./FsmControls";
import { StageTimeline } from "./StageTimeline";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DesignFileUpload } from "./DesignFileUpload";
import { PriorityToggle } from "./PriorityToggle";
import { OrderItemCard } from "./OrderItemCard";
import { PaymentLedgerPanel } from "./PaymentLedgerPanel";
import { AddItemModal } from "./AddItemModal";
import { EditOrderModal } from "./EditOrderModal";
import { MaterialChecklistModal } from "./MaterialChecklistModal";
import { OrderEventsTimeline } from "./OrderEventsTimeline";
import { Button } from "@/components/ui/button";
import {
  Edit2,
  Trash2,
  X,
  MessageSquare,
  ClipboardCheck,
  Package,
  IndianRupee,
  Activity,
  Image as ImageIcon,
  TrendingUp,
  User,
  Phone,
  Plus,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useOrder } from "@/hooks/useOrders";
import { buildCustomerWhatsAppUrl } from "@/lib/notifications/templates";
import { parseMaterialsChecklist } from "@/lib/materials";
import { StatusBadge } from "@/components/shared/Badges";
import type { DesignFile, Order, OrderItem, OrderStage, QcCheck } from "../../../types";

interface OrderDetail extends Order {
  customer_name?: string | null;
  customer_phone?: string | null;
  order_items?: Array<OrderItem & { order_stages: OrderStage[] }>;
}

interface OrderDetailViewProps {
  order: OrderDetail;
  isAdmin: boolean;
}

export function OrderDetailView({ order: initialOrder, isAdmin }: OrderDetailViewProps) {
  const { data: order = initialOrder } = useOrder<OrderDetail>(initialOrder.id, initialOrder);
  const searchParams = useSearchParams();
  const targetItemId = searchParams.get("item");
  const action = searchParams.get("action");
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [addItemOpen, setAddItemOpen] = useState(() => searchParams.get("add_item") === "true");
  const [editOrderOpen, setEditOrderOpen] = useState(false);
  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [allUsers, setAllUsers] = useState<Array<{ id: string; full_name: string | null }>>([]);
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (targetItemId) {
      const timer = setTimeout(() => {
        const el = document.getElementById(`item-${targetItemId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [targetItemId, order.order_items]);

  useEffect(() => {
    if (isAdmin) {
      fetch("/api/users")
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) setAllUsers(data);
        })
        .catch((err) => console.error("Failed to fetch users:", err));
    }
  }, [isAdmin]);

  const handleOwnerChange = async (newOwnerId: string) => {
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner_id: newOwnerId }),
      });
      if (!res.ok) throw new Error("Failed to reassign owner");
      queryClient.invalidateQueries({ queryKey: ["order", order.id] });
    } catch (err) {
      console.error(err);
      alert("Error reassigning owner");
    }
  };

  const isPhase2Order = order.track === null;
  const currentStage = order.order_stages?.find((s: OrderStage) => s.status === "in_progress");

  const handleDeleteFile = async (fileId: string) => {
    if (!window.confirm("Are you sure you want to delete this design file?")) return;

    try {
      const res = await fetch(`/api/orders/${order.id}/design-files/${fileId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to delete file");
      }

      queryClient.invalidateQueries({ queryKey: ["order", order.id] });
      router.refresh();
    } catch (err: unknown) {
      console.error("File deletion failed:", err);
      alert(err instanceof Error ? err.message : "Failed to delete file");
    }
  };

  const OrderHeader = () => {
    const customer = Array.isArray(order.customers) ? order.customers[0] : order.customers;
    const customerName = customer?.name || order.customer_name || null;
    const customerPhone = customer?.phone || order.customer_phone || null;
    const cleanPhone = (customerPhone || "").replace(/[^0-9]/g, "");
    const isPhoneInvalid = !customerPhone || cleanPhone.length < 10;

    const deliveryDateStr = order.delivery_date
      ? order.delivery_date.includes("T")
        ? order.delivery_date.split("T")[0]
        : order.delivery_date
      : null;

    const whatsAppUrl = !isPhoneInvalid
      ? buildCustomerWhatsAppUrl({
          order_number: order.order_number,
          customer_name: customerName,
          customer_phone: customerPhone,
          delivery_date: deliveryDateStr,
        })
      : "";

    return (
      <div className="rounded-2xl bg-surface text-text-primary border border-border p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-text-muted">
                Job Card
              </span>
              <StatusBadge status={order.status} />
              <Badge variant="outline">
                {isPhase2Order ? "Multi-Item" : `Track ${order.track}`}
              </Badge>
            </div>
            <h1 className="text-[length:var(--text-hero)] font-mono font-bold text-text-primary tracking-tight">
              #{order.order_number}
            </h1>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => !isPhoneInvalid && whatsAppUrl && window.open(whatsAppUrl, "_blank")}
              disabled={isPhoneInvalid}
              title={isPhoneInvalid ? "Customer phone number missing" : undefined}
              className="bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white min-h-[44px] sm:min-h-[40px] px-4 rounded-xl flex items-center gap-2 font-semibold text-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Send WhatsApp Alert</span>
            </button>

            <div className="flex items-center gap-3 bg-surface-raised border border-border rounded-xl px-3.5 py-2">
              <div className="w-8 h-8 rounded-lg bg-primary-soft text-primary flex items-center justify-center font-mono font-bold text-xs">
                {order.owner?.full_name?.charAt(0) || "U"}
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-text-muted">
                  Owner
                </span>
                {isAdmin ? (
                  <select
                    className="bg-transparent text-xs font-semibold text-text-primary focus:outline-none -ml-1 cursor-pointer"
                    value={order.owner?.id || ""}
                    onChange={(e) => handleOwnerChange(e.target.value)}
                  >
                    <option value="" disabled className="text-black bg-white">
                      Select Owner
                    </option>
                    {allUsers.map((u) => (
                      <option key={u.id} value={u.id} className="text-black bg-white">
                        {u.full_name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-xs font-semibold text-text-primary">
                    {order.owner?.full_name || "Unassigned"}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const OrderBentoMeta = () => {
    const checklistItems = parseMaterialsChecklist(order.materials_checklist);
    const verifiedCount = checklistItems.filter((i) => i.verified).length;
    const totalMaterials = checklistItems.length;
    const allVerified = totalMaterials > 0 && verifiedCount === totalMaterials;

    return (
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
        {/* Customer Bento Card (4 cols) */}
        <Card className="md:col-span-4 h-full">
          <CardHeader className="border-b border-border/80 pb-3">
            <CardTitle className="text-base font-display flex items-center gap-2">
              <User className="w-4 h-4 text-primary" />
              <span>Customer</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 space-y-3 text-sm">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">Name</p>
              <p className="font-semibold text-text-primary mt-0.5">
                {order.customers?.name || "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">Phone</p>
              <p className="font-mono font-medium text-text-primary mt-0.5 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-primary/70" />
                {order.customers?.phone || "—"}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Order Info Bento Card (5 cols) */}
        <Card className="md:col-span-5 h-full">
          <CardHeader className="border-b border-border/80 pb-3 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base font-display">Order Specs</CardTitle>
            {isAdmin && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setEditOrderOpen(true)}
                className="text-primary hover:bg-primary-soft gap-1.5 h-8 px-2.5"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span className="text-xs">Edit</span>
              </Button>
            )}
          </CardHeader>
          <CardContent className="pt-4 space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                  Delivery Date
                </p>
                <p className="font-mono font-semibold text-text-primary mt-0.5">
                  {order.delivery_date ? new Date(order.delivery_date).toLocaleDateString("en-IN") : "TBD"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                  Quoted Amount
                </p>
                <p className="font-mono font-semibold text-text-primary mt-0.5">
                  {order.quoted_amount ? `₹${order.quoted_amount.toLocaleString("en-IN")}` : "Not set"}
                </p>
              </div>
            </div>

            <div>
              {isAdmin ? (
                <PriorityToggle
                  orderId={order.id}
                  initialPriority={order.priority}
                  isAdmin={isAdmin}
                />
              ) : (
                <p className="text-xs text-text-secondary">
                  Priority: <strong>{order.priority ? "High" : "Normal"}</strong>
                </p>
              )}
            </div>

            {order.description && (
              <p className="text-xs text-text-secondary bg-surface-raised p-2.5 rounded-xl border border-border/80">
                {order.description}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Materials Gate Bento Card (3 cols) */}
        <Card className="md:col-span-3 h-full flex flex-col justify-between">
          <CardHeader className="border-b border-border/80 pb-3">
            <CardTitle className="text-base font-display flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-primary" />
              <span>Hardware Gate</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 flex flex-col justify-between flex-1 gap-4">
            <div className="space-y-2">
              <div className="text-2xl font-mono font-bold text-text-primary tabular-nums">
                {verifiedCount}/{totalMaterials}
              </div>
              <p className="text-xs text-text-secondary">
                {totalMaterials > 0
                  ? `${totalMaterials} fitting${totalMaterials === 1 ? "" : "s"} tracked`
                  : "No hardware logged yet."}
              </p>
              {totalMaterials > 0 && (
                <Badge
                  variant={allVerified ? "default" : "outline"}
                  className={
                    allVerified
                      ? "bg-success-soft text-success border-success/25"
                      : "bg-warning-soft text-warning border-warning/25"
                  }
                >
                  {allVerified ? "All Verified" : "Pending Check"}
                </Badge>
              )}
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setMaterialModalOpen(true)}
              className="w-full gap-1.5"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-primary" />
              <span>Manage Checklist</span>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  };

  const FilesAndPhotos = () => (
    <Card>
      <CardHeader className="border-b border-border/80 pb-4">
        <CardTitle className="text-lg font-display flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-primary-soft border border-primary/15 text-primary flex items-center justify-center shrink-0">
            <ImageIcon className="w-4 h-4" />
          </span>
          <span>Design Specs & QC Proofs</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-5 space-y-6">
        <div>
          <h3 className="text-xs font-mono font-semibold text-text-muted uppercase tracking-wider mb-3">
            Design Files
          </h3>
          {order.design_files && order.design_files.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {order.design_files.map((file: DesignFile) => (
                <div
                  key={file.id}
                  className="relative group rounded-xl overflow-hidden border border-border aspect-square"
                >
                  <img
                    src={file.file_url}
                    alt={file.file_name || "Design file"}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity gap-2">
                    <a
                      href={file.file_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-white bg-primary px-3 py-1.5 rounded-lg hover:bg-primary-hover"
                    >
                      View
                    </a>
                    {isAdmin && (
                      <button
                        onClick={() => handleDeleteFile(file.id)}
                        className="p-2 bg-danger text-white rounded-lg hover:opacity-90"
                        title="Delete File"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-muted">No design specs uploaded yet.</p>
          )}
        </div>

        <div>
          <h3 className="text-xs font-mono font-semibold text-text-muted uppercase tracking-wider mb-3">
            QC Proofs
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {(() => {
              const phase1Proofs: QcCheck[] =
                order.order_stages
                  ?.flatMap((s: OrderStage) => s.qc_checks || [])
                  .filter((qc: QcCheck) => Boolean(qc.photo_url)) || [];
              const phase2Proofs: QcCheck[] =
                order.order_items
                  ?.flatMap((i) => i.order_stages?.flatMap((s: OrderStage) => s.qc_checks || []) || [])
                  .filter((qc: QcCheck) => Boolean(qc.photo_url)) || [];
              const allProofs = [...phase1Proofs, ...phase2Proofs];

              return allProofs.length > 0 ? (
                allProofs.map((qc: QcCheck) => (
                  <div
                    key={qc.id}
                    className="relative group rounded-xl overflow-hidden border border-success/40 aspect-square"
                  >
                    <img
                      src={qc.photo_url || ""}
                      alt="QC Proof"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <a
                        href={qc.photo_url || undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-white bg-success px-3 py-1.5 rounded-lg"
                      >
                        Verify Proof
                      </a>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-text-muted">No QC proofs captured yet.</p>
              );
            })()}
          </div>
        </div>
      </CardContent>
    </Card>
  );

  if (isPhase2Order) {
    return (
      <div className="max-w-7xl mx-auto py-2 sm:py-4 animate-fade-in flex flex-col gap-6 pb-20">
        <OrderHeader />
        <OrderBentoMeta />

        {/* Production Items Stage */}
        <Card>
          <CardHeader className="border-b border-border/80 pb-4 flex flex-row items-center justify-between space-y-0">
            <div className="space-y-1">
              <CardTitle className="text-lg sm:text-xl font-display flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-primary-soft border border-primary/15 text-primary flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" />
                </span>
                <span>Production Items</span>
                <span className="font-mono text-xs text-text-secondary bg-surface-raised px-2 py-0.5 rounded-md border border-border">
                  {order.order_items?.length || 0}
                </span>
              </CardTitle>
              <p className="text-xs text-text-secondary">
                Advance stages, confirm sanding, or flag shop floor blocks per piece.
              </p>
            </div>
            <Button onClick={() => setAddItemOpen(true)} className="gap-1.5">
              <Plus className="w-4 h-4" />
              <span>Add Item</span>
            </Button>
          </CardHeader>

          <CardContent className="pt-5 space-y-4">
            {targetItemId && action === "quick_advance" && !bannerDismissed && (
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-primary-soft border border-primary/25 text-primary text-xs sm:text-sm font-semibold">
                <div className="flex items-center gap-2">
                  <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
                  <span>Scan-to-Advance Active: Scanned item highlighted below.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBannerDismissed(true)}
                  className="text-primary/70 hover:text-primary p-1 rounded-lg"
                  aria-label="Dismiss notification"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {order.order_items && order.order_items.length > 0 ? (
              order.order_items.map((item) => {
                const isTarget = item.id === targetItemId;
                return (
                  <div
                    key={item.id}
                    id={`item-${item.id}`}
                    className={
                      isTarget
                        ? "ring-2 ring-primary shadow-md rounded-2xl transition-all duration-300"
                        : "transition-all duration-300"
                    }
                  >
                    <OrderItemCard item={item} orderId={order.id} />
                  </div>
                );
              })
            ) : (
              <div className="p-10 text-center border border-dashed border-border rounded-2xl bg-surface-raised/40">
                <p className="text-sm text-text-secondary">No items added to this order yet.</p>
                <Button onClick={() => setAddItemOpen(true)} variant="secondary" className="mt-3 text-xs">
                  Add First Item
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Bottom Bento Split: Payments (6 cols) + Activity & Files (6 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-6">
            <CardHeader className="border-b border-border/80 pb-4">
              <CardTitle className="text-lg font-display flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-primary-soft border border-primary/15 text-primary flex items-center justify-center shrink-0">
                  <IndianRupee className="w-4 h-4" />
                </span>
                <span>Payment Ledger</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <PaymentLedgerPanel orderId={order.id} isAdmin={isAdmin} />
            </CardContent>
          </Card>

          <div className="lg:col-span-6 space-y-6">
            <Card>
              <CardHeader className="border-b border-border/80 pb-4">
                <CardTitle className="text-lg font-display flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-primary-soft border border-primary/15 text-primary flex items-center justify-center shrink-0">
                    <Activity className="w-4 h-4" />
                  </span>
                  <span>Floor Activity</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-5">
                <OrderEventsTimeline orderId={order.id} />
              </CardContent>
            </Card>

            <FilesAndPhotos />
            <DesignFileUpload orderId={order.id} />
          </div>
        </div>

        <AddItemModal open={addItemOpen} onOpenChange={setAddItemOpen} orderId={order.id} />
        <EditOrderModal open={editOrderOpen} onOpenChange={setEditOrderOpen} order={order} />
        <MaterialChecklistModal
          open={materialModalOpen}
          onOpenChange={setMaterialModalOpen}
          orderId={order.id}
          rawChecklist={order.materials_checklist}
          orderItems={order.order_items?.map((item) => ({ id: item.id, name: item.name })) || []}
          canEdit={true}
        />
      </div>
    );
  }

  // Legacy Single-Item View
  return (
    <div className="max-w-7xl mx-auto py-2 sm:py-4 animate-fade-in space-y-6 pb-20">
      <OrderHeader />
      <OrderBentoMeta />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <FsmControls order={order} currentStage={currentStage} />
          <DesignFileUpload orderId={order.id} />
          <FilesAndPhotos />
          <Card>
            <CardHeader className="border-b border-border/80 pb-4">
              <CardTitle className="text-lg font-display flex items-center gap-2">
                <Activity className="w-4 h-4 text-primary" />
                <span>Floor Activity</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <OrderEventsTimeline orderId={order.id} />
            </CardContent>
          </Card>
        </div>

        <Card className="lg:col-span-4 sticky top-20">
          <CardHeader className="border-b border-border/80 pb-4">
            <CardTitle className="text-lg font-display flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              <span>Production Track</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-5">
            {order.order_stages && order.order_stages.length > 0 ? (
              <StageTimeline stages={order.order_stages} />
            ) : (
              <div className="text-center py-8 text-text-secondary bg-surface-raised rounded-xl border border-dashed border-border">
                <p className="text-sm">Production hasn&apos;t started yet.</p>
                <p className="text-xs mt-1">Confirm the order to generate stages.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <EditOrderModal open={editOrderOpen} onOpenChange={setEditOrderOpen} order={order} />
      <MaterialChecklistModal
        open={materialModalOpen}
        onOpenChange={setMaterialModalOpen}
        orderId={order.id}
        rawChecklist={order.materials_checklist}
        orderItems={order.order_items?.map((item) => ({ id: item.id, name: item.name })) || []}
        canEdit={true}
      />
    </div>
  );
}
