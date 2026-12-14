"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Trash2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

interface DeletedOrder {
  id: string;
  order_number: string;
  deleted_at: string;
  customers?: { name?: string } | { name?: string }[] | null;
}

export function RecycleBinClient({ initialOrders }: { initialOrders: DeletedOrder[] }) {
  const [orders, setOrders] = useState(initialOrders);
  const supabase = createClient();
  const queryClient = useQueryClient();
  const router = useRouter();

  const handleRestore = async (id: string) => {
    try {
      const { error } = await supabase
        .from("orders")
        .update({ deleted_at: null })
        .eq("id", id);

      if (error) throw error;

      setOrders(orders.filter((o) => o.id !== id));
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["kanban"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      router.refresh();
      toast.success("Order restored");
    } catch (error) {
      console.error("Restore failed:", error);
      toast.error("Failed to restore order.");
    }
  };

  const handleHardDelete = async (id: string) => {
    if (
      !confirm(
        "Permanently delete this order and all related files? This cannot be undone."
      )
    )
      return;

    try {
      const { error } = await supabase.from("orders").delete().eq("id", id);
      if (error) throw error;
      setOrders(orders.filter((o) => o.id !== id));
      toast.success("Order permanently deleted");
    } catch (error) {
      console.error("Hard delete failed:", error);
      toast.error("Failed to permanently delete order.");
    }
  };

  if (orders.length === 0) {
    return (
      <Card>
        <CardContent className="p-12 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-surface-raised border border-border mx-auto flex items-center justify-center text-text-muted">
            <Trash2 className="w-5 h-5" />
          </div>
          <p className="font-display font-semibold text-text-primary text-base">
            Recycle bin is empty
          </p>
          <p className="text-xs text-text-secondary">
            Deleted orders appear here for safe recovery before permanent removal.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((order) => (
        <Card key={order.id}>
          <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-mono text-xs font-semibold text-danger bg-danger-soft border border-danger/20 px-2.5 py-0.5 rounded-lg inline-block">
                {order.order_number}
              </div>
              <p className="font-semibold text-text-primary">
                {(Array.isArray(order.customers)
                  ? order.customers[0]?.name
                  : order.customers?.name) || "Unknown Customer"}
              </p>
              <p className="text-xs font-mono text-text-muted">
                Deleted {new Date(order.deleted_at).toLocaleString("en-IN")}
              </p>
            </div>

            <div className="flex gap-2 w-full sm:w-auto">
              <Button
                variant="secondary"
                size="sm"
                className="flex-1 sm:flex-none text-success border-success/30 hover:bg-success-soft gap-1.5"
                onClick={() => handleRestore(order.id)}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore</span>
              </Button>
              <Button
                variant="danger"
                size="sm"
                className="flex-1 sm:flex-none gap-1.5"
                onClick={() => handleHardDelete(order.id)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Permanently</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
