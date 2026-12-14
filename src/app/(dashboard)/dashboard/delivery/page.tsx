"use client";
import { DeliveryLoadStrip } from "@/components/orders/DeliveryLoadStrip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function DeliveryPage() {
  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-3xl font-display font-bold text-text-primary">Delivery Calendar</h1>
        <p className="text-text-secondary mt-1">Overdue backlog and upcoming delivery load across the next 8 weeks.</p>
      </div>

      <Card>
        <CardHeader className="border-b border-border/80 pb-4">
          <CardTitle className="text-lg font-display">8-Week Dispatch Capacity</CardTitle>
          <p className="text-xs text-text-muted mt-0.5">
            Weekly order commitments grouped by promised delivery window
          </p>
        </CardHeader>
        <CardContent className="pt-6">
          <DeliveryLoadStrip />
        </CardContent>
      </Card>
    </div>
  );
}
