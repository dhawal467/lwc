"use client";

import React, { useState, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useOutstandingReport } from "@/hooks/useFinance";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/shared/Badges";
import {
  Download,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  ReceiptIndianRupee,
  CheckCircle2,
  BarChart3,
} from "lucide-react";
import { cn, formatINR } from "@/lib/utils";
import { ExportModal } from "@/components/shared/ExportModal";

const FinanceReceivablesChart = dynamic(
  () =>
    import("./FinanceReceivablesChart").then((m) => m.FinanceReceivablesChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-[230px] w-full rounded-xl bg-surface-raised animate-pulse" />
    ),
  }
);

interface OrderReport {
  id?: string;
  order_number: string;
  status: string;
  quoted_amount: number;
  total_paid: number;
  balance_due: number;
}

interface CustomerReport {
  customer_id: string;
  customer_name: string;
  customer_phone?: string;
  total_quoted: number;
  total_paid: number;
  total_balance: number;
  orders?: OrderReport[];
}

export function FinanceDashboardClient() {
  const [showExportModal, setShowExportModal] = useState(false);
  const { data, isLoading, isError } = useOutstandingReport();
  const [expandedCustomers, setExpandedCustomers] = useState<Record<string, boolean>>({});

  const toggleCustomer = (customerId: string) => {
    setExpandedCustomers((prev) => ({
      ...prev,
      [customerId]: !prev[customerId],
    }));
  };

  const chartData = useMemo(() => {
    if (!data?.customers) return [];
    return (data.customers as CustomerReport[])
      .filter((c) => c.total_balance > 0)
      .map((c) => ({
        name: c.customer_name || "Unknown",
        outstanding: c.total_balance,
      }))
      .sort((a, b) => b.outstanding - a.outstanding);
  }, [data?.customers]);

  const settledCount = useMemo(() => {
    if (!data?.customers) return 0;
    return (data.customers as CustomerReport[]).filter((c) => c.total_balance <= 0).length;
  }, [data?.customers]);

  if (isError) {
    return (
      <div className="p-8 text-center text-danger flex flex-col items-center gap-2 border border-dashed border-danger/25 rounded-2xl bg-danger-soft/20">
        <AlertCircle className="w-8 h-8" />
        <span className="font-medium">Failed to load finance report.</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-24 lg:pb-12 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
            Finance Overview
          </h1>
          <p className="text-sm text-text-secondary font-body">
            Track outstanding customer balances, quoted totals, and payment receipts.
          </p>
        </div>

        <Button
          variant="secondary"
          className="w-full sm:w-auto gap-2"
          onClick={() => setShowExportModal(true)}
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-pulse">
          <div className="lg:col-span-5 h-60 bg-surface border border-border rounded-2xl" />
          <div className="lg:col-span-7 h-60 bg-surface border border-border rounded-2xl" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-5 flex flex-col gap-5">
              <Card className="border-l-[3px] border-l-primary flex-1">
                <CardContent className="p-6 flex flex-col justify-between h-full gap-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-text-secondary">
                      Total Outstanding Receivables
                    </span>
                    <span className="text-xs font-mono text-primary">Active balance</span>
                  </div>
                  <div>
                    <p className="text-[length:var(--text-kpi)] font-mono font-semibold tracking-tight tabular-nums text-text-primary">
                      {formatINR(data?.grand_total_outstanding || 0)}
                    </p>
                    <p className="text-xs text-text-muted mt-1.5">
                      Remaining customer balance across all billable jobs
                    </p>
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-2 gap-4">
                <Card>
                  <CardContent className="p-5 space-y-1.5">
                    <p className="text-xs font-medium text-text-muted">Billable Orders</p>
                    <p className="text-2xl font-mono font-semibold text-text-primary tabular-nums">
                      {data?.total_orders || 0}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-5 space-y-1.5">
                    <p className="text-xs font-medium text-text-muted">Settled Accounts</p>
                    <p className="text-2xl font-mono font-semibold text-success tabular-nums">
                      {settledCount}
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>

            <Card className="lg:col-span-7 flex flex-col justify-between">
              <CardHeader className="border-b border-border/80 pb-4 flex flex-row items-center justify-between space-y-0">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-primary" />
                  <CardTitle className="text-base font-display">
                    Outstanding by Customer
                  </CardTitle>
                </div>
                <span className="font-mono text-[11px] text-text-muted">
                  {chartData.length} open
                </span>
              </CardHeader>
              <CardContent className="pt-5 flex-1 flex items-center justify-center">
                {chartData.length > 0 ? (
                  <FinanceReceivablesChart data={chartData} />
                ) : (
                  <div className="py-10 text-center space-y-2">
                    <div className="w-11 h-11 rounded-2xl bg-success-soft text-success border border-success/25 mx-auto flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <p className="font-display font-semibold text-text-primary text-base">
                      Zero Unpaid Balances
                    </p>
                    <p className="text-xs text-text-secondary max-w-xs mx-auto">
                      All customer accounts in the ledger are currently settled.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader className="border-b border-border/80 pb-4 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base font-display">
                Customer Accounts Ledger
              </CardTitle>
              <span className="font-mono text-xs text-text-muted">
                Click any row to expand orders
              </span>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-surface-raised border-b border-border/80 text-[11px] font-mono uppercase tracking-wider text-text-muted font-semibold">
                  <tr>
                    <th className="px-5 py-3.5 w-10"></th>
                    <th className="px-5 py-3.5">Customer</th>
                    <th className="px-5 py-3.5 text-center">Orders</th>
                    <th className="px-5 py-3.5 text-right">Total Quoted</th>
                    <th className="px-5 py-3.5 text-right">Total Paid</th>
                    <th className="px-5 py-3.5 text-right">Balance Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {!data?.customers || data.customers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-16 text-center">
                        <div className="flex flex-col items-center justify-center text-text-muted">
                          <ReceiptIndianRupee className="w-10 h-10 mb-3 opacity-30" />
                          <p className="text-sm font-medium text-text-secondary">
                            No customer ledger entries found.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    (data.customers as CustomerReport[]).map((customer) => {
                      const isExpanded = expandedCustomers[customer.customer_id];
                      const isSettled = customer.total_balance <= 0;

                      return (
                        <React.Fragment key={customer.customer_id}>
                          <tr
                            onClick={() => toggleCustomer(customer.customer_id)}
                            className={cn(
                              "hover:bg-surface-raised/80 transition-colors cursor-pointer group",
                              isExpanded && "bg-surface-raised/60"
                            )}
                          >
                            <td className="px-5 py-4 text-text-muted group-hover:text-primary transition-colors">
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </td>
                            <td className="px-5 py-4">
                              <p className="font-semibold text-text-primary group-hover:text-primary transition-colors">
                                {customer.customer_name || "Unknown Customer"}
                              </p>
                              {customer.customer_phone && (
                                <p className="text-xs text-text-muted font-mono mt-0.5">
                                  {customer.customer_phone}
                                </p>
                              )}
                            </td>
                            <td className="px-5 py-4 text-center">
                              <Badge variant="secondary">{customer.orders?.length || 0}</Badge>
                            </td>
                            <td className="px-5 py-4 text-right font-mono text-text-secondary font-semibold tabular-nums">
                              {formatINR(customer.total_quoted)}
                            </td>
                            <td className="px-5 py-4 text-right font-mono text-primary font-semibold tabular-nums">
                              {formatINR(customer.total_paid)}
                            </td>
                            <td className="px-5 py-4 text-right">
                              {isSettled ? (
                                <Badge className="bg-success-soft text-success border border-success/25 shadow-none">
                                  Settled
                                </Badge>
                              ) : (
                                <span className="font-mono text-warning font-bold text-base tabular-nums">
                                  {formatINR(customer.total_balance)}
                                </span>
                              )}
                            </td>
                          </tr>

                          {isExpanded && customer.orders && customer.orders.length > 0 && (
                            <tr>
                              <td colSpan={6} className="p-0 bg-surface-raised/50 border-b border-border/80">
                                <div className="px-6 sm:px-14 py-4">
                                  <div className="bg-surface border border-border/80 rounded-xl overflow-hidden">
                                    <table className="w-full text-xs text-left">
                                      <thead className="bg-surface-raised text-[10px] font-mono uppercase tracking-wider text-text-muted font-semibold border-b border-border/70">
                                        <tr>
                                          <th className="px-4 py-2.5">Order #</th>
                                          <th className="px-4 py-2.5">Status</th>
                                          <th className="px-4 py-2.5 text-right">Quoted</th>
                                          <th className="px-4 py-2.5 text-right">Paid</th>
                                          <th className="px-4 py-2.5 text-right">Balance</th>
                                          <th className="px-4 py-2.5 text-right">Action</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-border/50">
                                        {customer.orders.map((order: OrderReport) => (
                                          <tr
                                            key={order.id || order.order_number}
                                            className="hover:bg-surface-raised/60 transition-colors"
                                          >
                                            <td className="px-4 py-3 font-mono font-bold text-primary">
                                              {order.order_number}
                                            </td>
                                            <td className="px-4 py-3">
                                              <StatusBadge status={order.status} />
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-text-secondary tabular-nums">
                                              {formatINR(order.quoted_amount)}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-primary tabular-nums">
                                              {formatINR(order.total_paid)}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                                              {order.balance_due > 0 ? (
                                                <span className="text-warning">
                                                  {formatINR(order.balance_due)}
                                                </span>
                                              ) : (
                                                <span className="text-success">Settled</span>
                                              )}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                              <Link
                                                href={`/dashboard/orders/${order.id || order.order_number}`}
                                                className="inline-flex items-center justify-center rounded-lg text-xs font-semibold transition-colors border border-border bg-surface-raised hover:bg-surface h-7 px-3 text-text-primary"
                                                onClick={(e) => e.stopPropagation()}
                                              >
                                                View Order
                                              </Link>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <ExportModal open={showExportModal} onOpenChange={setShowExportModal} />
    </div>
  );
}
