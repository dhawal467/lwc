import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireWorkshopAuth(false);
    if (!auth.ok) return auth.response;
    const { supabase } = auth;

    const [
      { data: phase1Orders, error: phase1Error },
      { data: phase2Items, error: phase2Error },
    ] = await Promise.all([
      supabase
        .from("orders")
        .select(`
          id, order_number, track, status, priority, delivery_date, current_stage_key, created_at,
          customers ( name ),
          owner:users!owner_id ( full_name ),
          order_stages ( id, stage_key, status, started_at, sanding_complete, notes, photo_url ),
          design_files ( file_url, uploaded_at )
        `)
        .not("track", "is", null)
        .in("status", ["in_production", "on_hold", "dispatched"])
        .is("deleted_at", null),
      supabase
        .from("order_items")
        .select(`
          id, order_id, name, track, status, blocked, blocked_reason, blocked_note, blocked_at, photo_url, current_stage_key, quantity, created_at,
          order_stages ( id, stage_key, status, started_at, sanding_complete, notes, photo_url, qc_checks ( photo_url, passed ) ),
          orders (
            id,
            order_number,
            customer_id,
            priority,
            delivery_date,
            owner:users!owner_id ( full_name ),
            customers ( name ),
            design_files ( file_url, uploaded_at )
          )
        `)
        .in("status", ["in_production", "on_hold", "dispatched"])
        .is("deleted_at", null),
    ]);

    if (phase1Error) return internalErrorResponse("Kanban Phase 1", phase1Error);
    if (phase2Error) return internalErrorResponse("Kanban Phase 2", phase2Error);

    // Group all cards by their current active stage_key
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const groupedOrders: Record<string, any[]> = {};

    // Process Phase 1 orders
    (phase1Orders || []).forEach((order) => {
      let currentStage = order.order_stages?.find(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (s: any) => s.status === "in_progress"
      );

      // Fallback: if no in_progress stage row exists, synthesise one from orders.current_stage_key
      if (!currentStage && order.current_stage_key) {
        currentStage = {
          id: `fallback-${order.id}`,
          stage_key: order.current_stage_key,
          status: "in_progress",
          started_at: order.created_at,
          sanding_complete: false,
          notes: null,
          photo_url: null,
        };
      }

      if (currentStage?.stage_key) {
        if (!groupedOrders[currentStage.stage_key]) {
          groupedOrders[currentStage.stage_key] = [];
        }
        const customer = Array.isArray(order.customers) ? order.customers[0] : order.customers;
        
        // Resolve thumbnail
        let thumbnail_url = null;
        if (order.design_files && order.design_files.length > 0) {
          thumbnail_url = order.design_files[0].file_url;
        }

        groupedOrders[currentStage.stage_key].push({
          ...order,
          customers: customer,
          owner_name: (order.owner as { full_name?: string } | null)?.full_name,
          currentStage,
          type: "order" as const,
          thumbnail_url,
          quantity: 1, // Phase 1 orders are typically single item
        });
      }
    });

    // Process Phase 2 item-level cards
    (phase2Items || []).forEach((item) => {
      let currentStage = item.order_stages?.find(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (s: any) => s.status === "in_progress"
      );

      // Fallback: synthesise stage from item.current_stage_key if no FSM row exists
      if (!currentStage && item.current_stage_key) {
        currentStage = {
          id: `fallback-${item.id}`,
          stage_key: item.current_stage_key,
          status: "in_progress",
          started_at: item.created_at,
          sanding_complete: false,
          notes: null,
          photo_url: null,
          qc_checks: [],
        };
      }

      if (currentStage?.stage_key) {
        if (!groupedOrders[currentStage.stage_key]) {
          groupedOrders[currentStage.stage_key] = [];
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const parentOrder = item.orders as any;
        const parentCustomer = Array.isArray(parentOrder?.customers)
          ? parentOrder.customers[0]
          : parentOrder?.customers;

        // Resolve thumbnail — item photo > QC photo > parent order design file
        let thumbnail_url = null;
        if (item.photo_url) {
          thumbnail_url = item.photo_url;
        } else if (currentStage.stage_key === 'qc_check' && currentStage.qc_checks && currentStage.qc_checks.length > 0) {
          thumbnail_url = currentStage.qc_checks[0].photo_url;
        } else if (parentOrder?.design_files && parentOrder.design_files.length > 0) {
          thumbnail_url = parentOrder.design_files[0].file_url;
        }

        groupedOrders[currentStage.stage_key].push({
          // Parent order info for display
          id: parentOrder?.id,
          order_number: parentOrder?.order_number,
          priority: parentOrder?.priority,
          delivery_date: parentOrder?.delivery_date,
          owner_name: (parentOrder?.owner as { full_name?: string } | null)?.full_name,
          customers: parentCustomer,
          // Item-specific fields
          item_id: item.id,
          item_name: item.name,
          track: item.track,
          status: item.status,
          quantity: item.quantity,
          photo_url: item.photo_url,
          item_photo_url: item.photo_url || null,
          blocked: item.blocked,
          blocked_reason: item.blocked_reason,
          blocked_at: item.blocked_at,
          order_stages: item.order_stages,
          currentStage,
          type: "item" as const,
          thumbnail_url,
        });
      }
    });

    return NextResponse.json(groupedOrders);
  } catch (error) {
    console.error("[Kanban API] Internal error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
