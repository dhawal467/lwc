"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/shared/Badges";
import {
  ArrowLeft,
  Edit2,
  Phone,
  MapPin,
  Trash2,
  Check,
  X,
  Loader2,
  ClipboardList,
  ArrowUpRight,
} from "lucide-react";

export default function CustomerDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = params;
  const [isEditing, setIsEditing] = useState(false);

  const [editForm, setEditForm] = useState({
    name: "",
    phone: "",
    address: "",
    notes: "",
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ["customer", id],
    queryFn: async () => {
      const res = await fetch(`/api/customers/${id}`);
      if (!res.ok) throw new Error("Failed to fetch customer");
      const json = await res.json();
      setEditForm({
        name: json.customer.name || "",
        phone: json.customer.phone || "",
        address: json.customer.address || "",
        notes: json.customer.notes || "",
      });
      return json;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (updates: {
      name: string;
      phone: string;
      address: string;
      notes: string;
    }) => {
      const res = await fetch(`/api/customers/${id}`, {
        method: "PATCH",
        body: JSON.stringify(updates),
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error("Update failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customer", id] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      setIsEditing(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/customers/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      router.push("/dashboard/customers");
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (isError || !data?.customer) {
    return (
      <div className="text-center py-16 text-danger font-medium border border-danger/20 bg-danger-soft p-6 rounded-2xl">
        Failed to load customer details.
      </div>
    );
  }

  const { customer, orders } = data;

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      <div className="flex items-center gap-4">
        <Button
          variant="secondary"
          size="icon"
          onClick={() => router.back()}
          aria-label="Go back"
          className="rounded-xl"
        >
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div className="space-y-0.5">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
            {customer.name}
          </h1>
          <p className="text-sm text-text-secondary">
            Client profile and workshop job history
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-4">
          <CardHeader className="border-b border-border/80 pb-4 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base font-display">Contact Details</CardTitle>
            {!isEditing && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsEditing(true)}
                aria-label="Edit customer"
                className="h-8 px-2.5 gap-1.5 text-primary hover:bg-primary-soft"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span className="text-xs">Edit</span>
              </Button>
            )}
          </CardHeader>
          <CardContent className="pt-5">
            {!isEditing ? (
              <div className="space-y-5">
                <div>
                  <p className="font-mono text-[11px] text-text-muted uppercase tracking-wider">
                    Added {new Date(customer.created_at).toLocaleDateString("en-IN")}
                  </p>
                </div>

                <div className="space-y-3.5">
                  <a
                    href={`tel:${customer.phone}`}
                    className="flex items-center gap-3 text-text-primary hover:text-primary transition-colors"
                  >
                    <Phone className="w-4 h-4 shrink-0 text-primary" />
                    <span className="font-mono text-sm">{customer.phone}</span>
                  </a>
                  <div className="flex items-start gap-3 text-text-secondary">
                    <MapPin className="w-4 h-4 shrink-0 text-primary mt-0.5" />
                    <span className="text-sm leading-relaxed">
                      {customer.address || "No address provided"}
                    </span>
                  </div>
                </div>

                {customer.notes && (
                  <div className="pt-4 border-t border-border/80">
                    <h3 className="text-[11px] font-mono font-semibold text-text-muted uppercase tracking-wider mb-1.5">
                      Notes
                    </h3>
                    <p className="text-sm text-text-primary whitespace-pre-wrap bg-surface-raised p-3 rounded-xl border border-border/70">
                      {customer.notes}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-mono uppercase tracking-wider font-semibold text-text-secondary">
                    Name
                  </label>
                  <Input
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-mono uppercase tracking-wider font-semibold text-text-secondary">
                    Phone
                  </label>
                  <Input
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-mono uppercase tracking-wider font-semibold text-text-secondary">
                    Address
                  </label>
                  <Input
                    value={editForm.address}
                    onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-mono uppercase tracking-wider font-semibold text-text-secondary">
                    Notes
                  </label>
                  <textarea
                    className="flex w-full rounded-xl border border-border bg-surface-raised/70 px-3.5 py-2.5 text-base sm:text-sm focus-visible:outline-none focus-visible:border-border-focus focus-visible:ring-2 focus-visible:ring-primary/20 min-h-[80px]"
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  />
                </div>

                <div className="flex gap-2 pt-3 border-t border-border/80">
                  <Button
                    variant="default"
                    className="flex-1 gap-1.5"
                    onClick={() => updateMutation.mutate(editForm)}
                    disabled={updateMutation.isPending}
                  >
                    <Check className="w-4 h-4" /> Save
                  </Button>
                  <Button
                    variant="secondary"
                    className="flex-1 gap-1.5"
                    onClick={() => setIsEditing(false)}
                    disabled={updateMutation.isPending}
                  >
                    <X className="w-4 h-4" /> Cancel
                  </Button>
                </div>
                <Button
                  variant="ghost"
                  className="w-full text-danger hover:bg-danger-soft gap-1.5"
                  onClick={() => {
                    if (confirm("Permanently delete this customer?")) {
                      deleteMutation.mutate();
                    }
                  }}
                  disabled={deleteMutation.isPending}
                >
                  <Trash2 className="w-4 h-4" /> Delete Customer
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader className="border-b border-border/80 pb-4 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-lg font-display">Order History</CardTitle>
            <span className="font-mono text-xs text-text-muted">
              {orders?.length || 0} {orders?.length === 1 ? "order" : "orders"}
            </span>
          </CardHeader>
          <CardContent className="pt-0">
            {orders && orders.length === 0 ? (
              <div className="text-center py-12 space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-surface-raised border border-border mx-auto flex items-center justify-center text-text-muted">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium text-text-secondary">
                  No orders logged for this customer yet.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/70">
                {(
                  orders as {
                    id: string;
                    order_number: string;
                    description?: string;
                    status: string;
                    created_at: string;
                  }[]
                )?.map((order) => (
                  <Link
                    key={order.id}
                    href={`/dashboard/orders/${order.id}`}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-raised/80 px-3 -mx-3 transition-colors rounded-xl group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="font-mono text-xs font-semibold text-primary bg-primary-soft border border-primary/15 px-2.5 py-1 rounded-lg shrink-0 group-hover:bg-primary group-hover:text-white transition-colors">
                        {order.order_number}
                      </span>
                      <span className="text-sm font-medium text-text-primary truncate">
                        {order.description || "Custom Production Order"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <StatusBadge status={order.status} />
                      <span className="text-xs text-text-muted font-mono">
                        {new Date(order.created_at).toLocaleDateString("en-IN")}
                      </span>
                      <ArrowUpRight className="w-4 h-4 text-text-muted group-hover:text-primary transition-colors" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
