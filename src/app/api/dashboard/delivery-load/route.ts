import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";
import { getTodayIST } from "@/lib/date";
import { startOfWeek, endOfWeek, addWeeks, format, isWithinInterval, parseISO } from "date-fns";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const todayStr = getTodayIST();
  const today = parseISO(todayStr);
  const startDate = startOfWeek(today, { weekStartsOn: 1 }); // Monday
  const endDate = endOfWeek(addWeeks(startDate, 7), { weekStartsOn: 1 });

  const [
    { data: orders, error },
    { data: backlogRaw, error: backlogError },
  ] = await Promise.all([
    supabase
      .from("orders")
      .select(`
        id,
        order_number,
        delivery_date,
        status,
        customers ( name ),
        owner:users!owner_id ( full_name ),
        order_items ( id )
      `)
      .is("deleted_at", null)
      .not("status", "in", "(completed,dispatched,cancelled)")
      .gte("delivery_date", format(startDate, "yyyy-MM-dd"))
      .lte("delivery_date", format(endDate, "yyyy-MM-dd"))
      .order("delivery_date", { ascending: true }),
    supabase
      .from("orders")
      .select(`
        id,
        order_number,
        delivery_date,
        status,
        customers ( name ),
        owner:users!owner_id ( full_name ),
        order_items ( id )
      `)
      .is("deleted_at", null)
      .not("status", "in", "(completed,dispatched,cancelled)")
      .lt("delivery_date", todayStr)
      .order("delivery_date", { ascending: true }),
  ]);

  if (error) return internalErrorResponse("Delivery Load GET", error);
  if (backlogError) return internalErrorResponse("Delivery Load Backlog GET", backlogError);

  type OrderRow = {
    id: string;
    order_number: string;
    delivery_date: string | null;
    status: string;
    customers: { name?: string } | { name?: string }[] | null;
    owner: { full_name?: string } | { full_name?: string }[] | null;
    order_items: { id: string }[] | null;
  };

  const mapOrder = (o: OrderRow) => ({
    id: o.id,
    order_number: o.order_number,
    customer_name: (Array.isArray(o.customers) ? o.customers[0]?.name : o.customers?.name) || "Unknown",
    item_count: o.order_items?.length || 0,
    status: o.status,
    owner_name: (Array.isArray(o.owner) ? o.owner[0]?.full_name : o.owner?.full_name) || "Unassigned",
    delivery_date: o.delivery_date,
  });

  // Group upcoming orders by week
  const weeks = [];
  for (let i = 0; i < 8; i++) {
    const weekStart = addWeeks(startDate, i);
    const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });

    const weekOrders = (orders || [])
      .filter(o => {
        if (!o.delivery_date) return false;
        try {
          const d = parseISO(o.delivery_date);
          if (isNaN(d.getTime())) return false;
          return isWithinInterval(d, { start: weekStart, end: weekEnd });
        } catch {
          return false;
        }
      })
      .map(mapOrder);

    weeks.push({
      weekStart: format(weekStart, "yyyy-MM-dd"),
      weekEnd: format(weekEnd, "yyyy-MM-dd"),
      orders: weekOrders,
    });
  }

  const backlog = (backlogRaw || []).map(mapOrder);

  return NextResponse.json({ weeks, backlog });
}
