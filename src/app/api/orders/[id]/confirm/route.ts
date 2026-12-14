/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service";
import { TRACK_A_STAGES, TRACK_B_STAGES } from "@/lib/fsm/tracks";
import { NextResponse } from "next/server";

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const supabase = createClient();
  const orderId = params.id;

  // 1. Authentication Check (Must be an authenticated user to initiate confirmation)
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // 1b. Role check — admin or manager only
  const { data: profile } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profile?.role !== "admin" && profile?.role !== "manager") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Create service client tagged with the actor's ID for audit attribution
  const serviceSupabase = createServiceRoleClient(user.id);

  // 2. Fetch the order
  const { data: order, error: fetchError } = await serviceSupabase
    .from("orders")
    .select("id, track, status")
    .eq("id", orderId)
    .single();

  if (fetchError || !order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.status !== "confirmed") {
    return NextResponse.json(
      { error: `Order cannot be confirmed in status: ${order.status}` },
      { status: 400 }
    );
  }

  // 3. Determine stages based on track
  const trackKey = order.track?.toUpperCase();
  const stages = trackKey === "A" ? TRACK_A_STAGES : trackKey === "B" ? TRACK_B_STAGES : null;

  if (!stages) {
    return NextResponse.json({ error: `Invalid track '${order.track}' defined for order` }, { status: 400 });
  }

  // 4. Prepare order_stages payload
  const now = new Date().toISOString();
  const orderStagesPayload = stages.map((stageKey, index) => ({
    order_id: orderId,
    stage_key: stageKey,
    sequence_position: (index + 1) * 10,
    status: index === 0 ? "in_progress" : "pending",
    started_at: index === 0 ? now : null,
  }));

  try {
    // 5. Atomically claim confirmed -> in_production before inserting stages
    const { data: claimedOrder, error: updateError } = await serviceSupabase
      .from("orders")
      .update({
        status: "in_production",
        current_stage_key: stages[0],
      })
      .eq("id", orderId)
      .eq("status", "confirmed")
      .select("id")
      .maybeSingle();

    if (updateError) throw updateError;
    if (!claimedOrder) {
      return NextResponse.json(
        { error: "Order was already confirmed by another session" },
        { status: 409 }
      );
    }

    // 6. Insert stages (using service role to bypass restrictive RLS)
    const { error: insertError } = await serviceSupabase
      .from("order_stages")
      .insert(orderStagesPayload);

    if (insertError) {
      await serviceSupabase
        .from("orders")
        .update({ status: "confirmed", current_stage_key: null })
        .eq("id", orderId);
      throw insertError;
    }

    return NextResponse.json({ 
        message: "Order confirmed and pushed to production",
        track: trackKey,
        current_stage: stages[0]
    });

  } catch (error: any) {
    console.error("FSM Transition Error:", error);
    return NextResponse.json({ error: error.message || "Failed to confirm order" }, { status: 500 });
  }
}
