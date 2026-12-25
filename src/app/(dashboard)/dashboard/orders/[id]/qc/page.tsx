import React from "react";
export const dynamic = "force-dynamic";
import { createClient } from "@/lib/supabase/server";
import { notFound, redirect } from "next/navigation";
import { QcChecklistForm } from "@/components/qc/QcChecklistForm";
import Link from "next/link";
import { Button } from "@/components/ui/button";

interface QcStageRow {
  id: string;
  order_item_id: string | null;
  status: string;
  stage_key: string;
}

export default async function QcPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ stageId?: string; itemId?: string }>;
}) {
  const { id } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const supabase = await createClient();

  const { data: order, error } = await supabase
    .from("orders")
    .select(
      `
      id,
      order_number,
      order_stages ( id, order_item_id, status, stage_key )
    `
    )
    .eq("id", id)
    .single();

  if (error || !order) {
    console.error("[QCPage] Failed to load order:", id, error);
    notFound();
  }

  const activeQcStages = ((order.order_stages as QcStageRow[] | null) ?? []).filter(
    (s) => s.stage_key === "qc_check" && s.status === "in_progress"
  );

  const requestedStageId = resolvedSearchParams?.stageId;
  const requestedItemId = resolvedSearchParams?.itemId;

  const currentStage =
    (requestedStageId
      ? activeQcStages.find((s) => s.id === requestedStageId)
      : undefined) ||
    (requestedItemId
      ? activeQcStages.find((s) => s.order_item_id === requestedItemId)
      : undefined) ||
    activeQcStages[0];

  if (!currentStage) {
    redirect(`/dashboard/orders/${id}`);
  }

  return (
    <div className="max-w-3xl mx-auto py-8 px-4 sm:px-6 animate-fade-in">
      <div className="mb-6">
        <Button variant="secondary" asChild className="mb-4">
          <Link href={`/dashboard/orders/${id}`}>← Back to Order</Link>
        </Button>
        <h1 className="text-3xl font-display font-semibold text-text-primary">
          QC Gate: Order #{order.order_number}
        </h1>
      </div>

      <QcChecklistForm orderId={order.id} orderStageId={currentStage.id} />
    </div>
  );
}
