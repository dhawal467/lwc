"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCustomers } from "@/hooks/useCustomers";
import type { Customer } from "@/hooks/useCustomers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import CustomerFormModal from "@/components/customers/CustomerFormModal";
import {
  ArrowLeft,
  Loader2,
  CheckCircle,
  AlertCircle,
  Search,
  UserPlus,
  ChevronDown,
  X,
  Calendar,
  Layers,
} from "lucide-react";
import { DeliveryLoadStrip } from "@/components/orders/DeliveryLoadStrip";

type OrderPayload = {
  customer_id: string;
  delivery_date?: string;
  description?: string;
  materials_checklist?: string;
  quoted_amount?: number;
};

type FormToast = { type: "success" | "error"; message: string } | null;

interface CreatableCustomerSelectProps {
  customers: Customer[];
  value: string;
  onChange: (customerId: string) => void;
  onCreateRequest: (name: string) => void;
  disabled?: boolean;
}

function CreatableCustomerSelect({
  customers,
  value,
  onChange,
  onCreateRequest,
  disabled,
}: CreatableCustomerSelectProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = customers.find((c) => c.id === value) ?? null;

  const filtered = query.trim()
    ? customers.filter(
        (c) =>
          c.name.toLowerCase().includes(query.toLowerCase()) ||
          c.phone.includes(query)
      )
    : customers;

  const showCreateOption =
    query.trim().length > 0 &&
    !customers.some((c) => c.name.toLowerCase() === query.toLowerCase().trim());

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleSelect(customer: Customer) {
    onChange(customer.id);
    setQuery("");
    setOpen(false);
  }

  function handleClear() {
    onChange("");
    setQuery("");
    setOpen(false);
  }

  function handleInputFocus() {
    setOpen(true);
  }

  function handleCreateClick() {
    const name = query.trim();
    setOpen(false);
    setQuery("");
    onCreateRequest(name);
  }

  return (
    <div ref={containerRef} className="relative">
      {selected && !open ? (
        <div
          className="flex items-center justify-between h-11 sm:h-10 rounded-xl border border-border bg-surface-raised/80 px-3.5 py-2 text-sm text-text-primary cursor-pointer hover:bg-surface transition-colors"
          onClick={() => {
            setOpen(true);
            setTimeout(() => inputRef.current?.focus(), 50);
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-6 h-6 rounded-lg bg-primary-soft text-primary font-mono font-bold text-xs flex items-center justify-center shrink-0">
              {selected.name[0]?.toUpperCase()}
            </div>
            <span className="font-medium truncate">{selected.name}</span>
            <span className="text-text-muted font-mono text-xs hidden sm:inline">
              {selected.phone}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              className="p-1 rounded-lg hover:bg-border/50 text-text-muted hover:text-text-primary transition-colors"
              aria-label="Clear customer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <ChevronDown className="w-4 h-4 text-text-muted" />
          </div>
        </div>
      ) : (
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
          <Input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={handleInputFocus}
            placeholder="Search customer by name or phone..."
            disabled={disabled}
            className="pl-10 pr-8"
          />
          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
        </div>
      )}

      {open && (
        <div className="absolute z-50 mt-1.5 w-full rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden animate-in fade-in-0 zoom-in-95 duration-150">
          <ul className="max-h-56 overflow-y-auto divide-y divide-border/50">
            {showCreateOption && (
              <li>
                <button
                  type="button"
                  onClick={handleCreateClick}
                  className="w-full flex items-center gap-2.5 px-4 py-3 text-sm font-semibold text-primary hover:bg-primary-soft/60 transition-colors text-left"
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>
                    Create <span className="underline">&ldquo;{query.trim()}&rdquo;</span> as new customer
                  </span>
                </button>
              </li>
            )}

            {filtered.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => handleSelect(c)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-surface-raised transition-colors text-left ${
                    c.id === value ? "bg-primary-soft/40 font-semibold" : ""
                  }`}
                >
                  <div className="w-7 h-7 rounded-lg bg-primary-soft text-primary font-mono font-bold text-xs flex items-center justify-center shrink-0">
                    {c.name[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium truncate text-text-primary">{c.name}</p>
                    <p className="text-text-muted font-mono text-xs">{c.phone}</p>
                  </div>
                </button>
              </li>
            ))}

            {filtered.length === 0 && !showCreateOption && (
              <li className="px-4 py-6 text-center text-sm text-text-muted">
                No customers found. Type a name to create one.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function NewOrderPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: customers = [], isLoading: customersLoading } = useCustomers();
  const [toast, setToast] = useState<FormToast>(null);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [prefillName, setPrefillName] = useState("");

  const [form, setForm] = useState<Partial<OrderPayload>>({
    customer_id: "",
    delivery_date: "",
    description: "",
    materials_checklist: "",
    quoted_amount: undefined,
  });

  const createOrder = useMutation({
    mutationFn: async (payload: OrderPayload) => {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Failed to create order");
      }
      return res.json();
    },
    onSuccess: (data: { id: string }) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      setToast({
        type: "success",
        message: "Order saved. Redirecting so you can add individual items...",
      });
      setTimeout(() => {
        if (data?.id) {
          router.push(`/dashboard/orders/${data.id}?add_item=true`);
        } else {
          router.push("/dashboard/orders");
        }
      }, 900);
    },
    onError: (err: Error) => {
      setToast({ type: "error", message: err.message });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);

    if (!form.customer_id) {
      setToast({ type: "error", message: "Please select or create a customer." });
      return;
    }

    const payload: OrderPayload = {
      customer_id: form.customer_id!,
      ...(form.delivery_date && { delivery_date: form.delivery_date }),
      ...(form.description && { description: form.description }),
      ...(form.materials_checklist && { materials_checklist: form.materials_checklist }),
      ...(form.quoted_amount && { quoted_amount: form.quoted_amount }),
    };

    createOrder.mutate(payload);
  };

  const update =
    (key: keyof OrderPayload) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setForm((prev) => ({ ...prev, [key]: e.target.value }));
    };

  function handleCreateRequest(name: string) {
    setPrefillName(name);
    setCustomerModalOpen(true);
  }

  function handleCustomerCreated(customer: Customer) {
    setForm((prev) => ({ ...prev, customer_id: customer.id }));
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      {/* Header */}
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
        <div className="space-y-1">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
            Create New Order
          </h1>
          <p className="text-sm text-text-secondary">
            Job number is generated automatically. Check dispatch load on the right before locking your delivery date.
          </p>
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center gap-3 p-4 rounded-xl border text-sm font-medium ${
            toast.type === "success"
              ? "bg-success-soft border-success/30 text-success"
              : "bg-danger-soft border-danger/25 text-danger"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          {toast.message}
        </div>
      )}

      {/* 2-Column Bento Order Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Order Specs Form */}
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-border/80 pb-4">
            <CardTitle className="text-lg font-display">Order Specifications</CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-1.5">
                <label className="text-xs font-mono uppercase tracking-wider font-semibold text-text-secondary">
                  Customer <span className="text-danger">*</span>
                </label>
                {customersLoading ? (
                  <div className="h-11 bg-border/40 rounded-xl animate-pulse" />
                ) : (
                  <CreatableCustomerSelect
                    customers={customers}
                    value={form.customer_id || ""}
                    onChange={(id) => setForm((prev) => ({ ...prev, customer_id: id }))}
                    onCreateRequest={handleCreateRequest}
                    disabled={createOrder.isPending}
                  />
                )}
                <p className="text-xs text-text-muted">
                  Search by name or phone, or type a new name to add them immediately.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-mono uppercase tracking-wider font-semibold text-text-secondary">
                    Delivery Date
                  </label>
                  <Input
                    type="date"
                    value={form.delivery_date}
                    onChange={update("delivery_date")}
                    className="w-full font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-mono uppercase tracking-wider font-semibold text-text-secondary">
                    Quoted Amount (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted text-sm font-mono font-semibold">
                      ₹
                    </span>
                    <Input
                      type="number"
                      value={form.quoted_amount ?? ""}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          quoted_amount: e.target.value ? Number(e.target.value) : undefined,
                        }))
                      }
                      placeholder="0.00"
                      className="pl-8 font-mono"
                      min="0"
                      step="0.01"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-mono uppercase tracking-wider font-semibold text-text-secondary">
                  Project Summary
                </label>
                <textarea
                  value={form.description}
                  onChange={update("description")}
                  placeholder="e.g. 6-seater teak dining table, natural matte finish..."
                  className="flex w-full rounded-xl border border-border bg-surface-raised/70 px-3.5 py-2.5 text-base sm:text-sm font-body text-text-primary placeholder:text-text-muted focus:outline-none focus:bg-surface focus:border-border-focus focus:ring-2 focus:ring-primary/20 min-h-[90px] resize-none transition-all"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-mono uppercase tracking-wider font-semibold text-text-secondary">
                  Hardware & Materials Checklist
                </label>
                <textarea
                  value={form.materials_checklist}
                  onChange={update("materials_checklist")}
                  placeholder="List fittings, hinges, or laminates, one per line..."
                  className="flex w-full rounded-xl border border-border bg-surface-raised/70 px-3.5 py-2.5 text-sm font-mono text-text-primary placeholder:text-text-muted focus:outline-none focus:bg-surface focus:border-border-focus focus:ring-2 focus:ring-primary/20 min-h-[85px] resize-none transition-all"
                />
              </div>

              <div className="flex items-center gap-3 pt-4 border-t border-border/80">
                <Button
                  type="submit"
                  variant="default"
                  className="flex-1 sm:flex-none sm:min-w-[170px]"
                  disabled={createOrder.isPending}
                >
                  {createOrder.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Create Order"
                  )}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => router.back()}
                  disabled={createOrder.isPending}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Right 5 Cols: Dispatch Capacity Advisor + Workflow Guide */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader className="border-b border-border/80 pb-4">
              <CardTitle className="text-base font-display flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary" />
                <span>8-Week Dispatch Capacity</span>
              </CardTitle>
              <p className="text-xs text-text-muted">
                Check existing delivery load before you lock in a promised date.
              </p>
            </CardHeader>
            <CardContent className="pt-5">
              <DeliveryLoadStrip highlightWeek={form.delivery_date || undefined} />
            </CardContent>
          </Card>

          <Card className="border-l-[3px] border-l-primary">
            <CardContent className="p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <Layers className="w-3.5 h-3.5" />
                <span>Next step after saving</span>
              </div>
              <p className="text-sm text-text-secondary leading-relaxed">
                Once saved, you&apos;ll add individual furniture items (Sofa, Dining Table, Wardrobe) with their own Track A or Track B workflows and printable QR job cards.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <CustomerFormModal
        open={customerModalOpen}
        onOpenChange={setCustomerModalOpen}
        initialName={prefillName}
        onCreated={handleCustomerCreated}
      />
    </div>
  );
}
