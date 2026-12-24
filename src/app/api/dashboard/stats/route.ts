import { NextResponse } from "next/server";
import { requireWorkshopAuth } from "@/lib/auth/api-auth";
import { getTodayIST } from "@/lib/date";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const today = getTodayIST();

  const [
    { count: activeOrders },
    { count: overdueOrders },
    { data: onHoldOrdersRows },
    { data: heldOrBlockedItems },
    { data: financialRows },
  ] = await Promise.all([
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .not("status", "in", "(completed,cancelled)")
      .is("deleted_at", null),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .lt("delivery_date", today)
      .not("status", "in", "(completed,dispatched,cancelled)")
      .is("deleted_at", null),
    supabase
      .from("orders")
      .select("id")
      .eq("status", "on_hold")
      .is("deleted_at", null),
    supabase
      .from("order_items")
      .select("order_id")
      .or("status.eq.on_hold,blocked.eq.true")
      .is("deleted_at", null),
    supabase
      .from("order_financials")
      .select("balance_due")
      .neq("status", "cancelled")
      .is("deleted_at", null),
  ]);

  const holdOrderIds = new Set<string>();
  for (const row of onHoldOrdersRows ?? []) {
    if (row.id) holdOrderIds.add(row.id);
  }
  for (const item of heldOrBlockedItems ?? []) {
    if (item.order_id) holdOrderIds.add(item.order_id);
  }

  const totalOutstanding = (financialRows ?? []).reduce((sum, row) => {
    const due = Number(row.balance_due) || 0;
    return sum + (due > 0 ? due : 0);
  }, 0);

  return NextResponse.json({
    activeOrders: activeOrders || 0,
    overdueOrders: overdueOrders || 0,
    onHoldOrders: holdOrderIds.size,
    totalOutstanding: Math.round(totalOutstanding * 100) / 100,
  });
}
