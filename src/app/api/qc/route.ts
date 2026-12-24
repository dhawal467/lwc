export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";
import { isSafeStorageOrHttpsUrl } from "@/lib/security/uploads";
import {
  advanceStage,
  advanceOrderItemStage,
  demoteOrderItemStage,
  sendBackOrderItemToStage,
  sendBackToStage,
} from "@/lib/fsm/engine";
import { logOrderEvent } from "@/lib/events";

export async function POST(req: Request) {
  try {
    const auth = await requireWorkshopAuth(false);
    if (!auth.ok) return auth.response;
    const { user } = auth;

    const {
      order_stage_id,
      passed,
      checklist_json,
      failure_notes,
      photo_url,
      remediation_stage,
    } = await req.json();

    if (!photo_url || !order_stage_id) {
      return NextResponse.json(
        { error: "order_stage_id and photo_url are required" },
        { status: 400 }
      );
    }

    if (
      typeof photo_url !== "string" ||
      !isSafeStorageOrHttpsUrl(photo_url, process.env.NODE_ENV !== "production")
    ) {
      return NextResponse.json(
        { error: "Invalid photo_url scheme" },
        { status: 400 }
      );
    }

    // 3. Use service role for writes (qc_checks has no INSERT RLS for authenticated users)
    const serviceSupabase = createServiceRoleClient(user.id);

    // Fetch order stage
    const { data: orderStage, error: stageError } = await serviceSupabase
      .from("order_stages")
      .select("id, order_id, order_item_id, stage_key, status, sequence_position")
      .eq("id", order_stage_id)
      .single();

    if (stageError || !orderStage) {
      return NextResponse.json({ error: "Order stage not found" }, { status: 404 });
    }

    if (orderStage.stage_key !== "qc_check" || orderStage.status !== "in_progress") {
      return NextResponse.json(
        { error: "QC checks can only be recorded on an active qc_check stage" },
        { status: 400 }
      );
    }

    // Invariant check: parent item or order must be active and not blocked/on_hold
    if (orderStage.order_item_id) {
      const { data: item, error: itemError } = await serviceSupabase
        .from("order_items")
        .select("id, blocked, status")
        .eq("id", orderStage.order_item_id)
        .single();

      if (itemError || !item) {
        return NextResponse.json({ error: "Order item not found" }, { status: 404 });
      }

      if (item.blocked || item.status !== "in_production") {
        return NextResponse.json(
          { error: "Item must be active and unblocked to perform QC." },
          { status: 400 }
        );
      }
    } else {
      const { data: parentOrder } = await serviceSupabase
        .from("orders")
        .select("status")
        .eq("id", orderStage.order_id)
        .single();

      if (!parentOrder || parentOrder.status !== "in_production") {
        return NextResponse.json(
          { error: "Order must be in_production to perform QC." },
          { status: 400 }
        );
      }
    }

    // Insert QC check record
    const { error: insertError } = await serviceSupabase
      .from("qc_checks")
      .insert({
        order_stage_id,
        passed,
        checklist_json,
        failure_notes,
        photo_url,
      });

    if (insertError) {
      return internalErrorResponse("QC Insert Error", insertError);
    }

    if (passed === true) {
      if (orderStage.order_item_id) {
        await advanceOrderItemStage(orderStage.order_item_id, user.id);
      } else {
        await advanceStage(orderStage.order_id, user.id);
      }

      // Fire qc_result event — non-blocking
      try {
        await logOrderEvent({
          orderId: orderStage.order_id,
          orderItemId: orderStage.order_item_id || undefined,
          actorId: user.id,
          eventType: "qc_result",
          payload: { passed: true, notes: failure_notes || null },
        });
      } catch {
        /* ignore event logging errors */
      }
    } else {
      let returnedToStage: string | null = remediation_stage || null;
      if (orderStage.order_item_id) {
        if (remediation_stage) {
          await sendBackOrderItemToStage(
            orderStage.order_item_id,
            remediation_stage,
            user.id
          );
        } else {
          await demoteOrderItemStage(orderStage.order_item_id, user.id);
        }
      } else {
        if (!returnedToStage) {
          const { data: prevStage } = await serviceSupabase
            .from("order_stages")
            .select("stage_key")
            .eq("order_id", orderStage.order_id)
            .is("order_item_id", null)
            .lt("sequence_position", orderStage.sequence_position ?? 99)
            .order("sequence_position", { ascending: false })
            .limit(1)
            .maybeSingle();
          returnedToStage = prevStage?.stage_key || "carpentry";
        }
        const targetStage = returnedToStage ?? "carpentry";
        returnedToStage = targetStage;
        await sendBackToStage(orderStage.order_id, targetStage, user.id);
      }

      // Fire qc_result event — non-blocking
      try {
        await logOrderEvent({
          orderId: orderStage.order_id,
          orderItemId: orderStage.order_item_id || undefined,
          actorId: user.id,
          eventType: "qc_result",
          payload: {
            passed: false,
            notes: failure_notes || null,
            returned_to_stage: returnedToStage || undefined,
            remediation_stage: remediation_stage || "demoted",
          },
        });
      } catch {
        /* ignore event logging errors */
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
