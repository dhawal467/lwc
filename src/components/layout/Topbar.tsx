"use client";

import { User, Menu, Plus } from "lucide-react";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { useDrawer } from "@/components/layout/MobileNav";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { BrandMark } from "@/components/layout/Sidebar";

function resolvePageTitle(pathname: string | null): string {
  if (!pathname || pathname === "/dashboard") return "Workshop Overview";
  if (pathname.startsWith("/dashboard/kanban")) return "Production Board";
  if (pathname.startsWith("/dashboard/delivery")) return "Delivery Calendar";
  if (pathname.startsWith("/dashboard/orders/new")) return "Create New Order";
  if (pathname.startsWith("/dashboard/orders/completed")) return "Order Archive";
  if (pathname.startsWith("/dashboard/orders/recycle-bin")) return "Recycle Bin";
  if (pathname.startsWith("/dashboard/orders")) return "Orders & Job Cards";
  if (pathname.startsWith("/dashboard/customers")) return "Customers";
  if (pathname.startsWith("/dashboard/workers/payroll")) return "Artisan Payroll";
  if (pathname.startsWith("/dashboard/workers")) return "Workers & Attendance";
  if (pathname.startsWith("/dashboard/treasury/log")) return "Fast Log Entry";
  if (pathname.startsWith("/dashboard/treasury/khata")) return "Party Khata";
  if (pathname.startsWith("/dashboard/treasury/calendar")) return "PDC & EMI Calendar";
  if (pathname.startsWith("/dashboard/treasury/reconcile")) return "Cash & Bank Reconcile";
  if (pathname.startsWith("/dashboard/treasury/reports")) return "Treasury Reports";
  if (pathname.startsWith("/dashboard/treasury/setup")) return "Opening Balance Setup";
  if (pathname.startsWith("/dashboard/treasury")) return "Treasury Hub";
  if (pathname.startsWith("/dashboard/finance")) return "Finance & Ledger";
  if (pathname.startsWith("/dashboard/settings")) return "Settings";
  if (pathname.startsWith("/dashboard/admin/logs")) return "System Audit Logs";
  return "Dashboard";
}

export function Topbar() {
  const { toggle } = useDrawer();
  const pathname = usePathname();
  const pageTitle = resolvePageTitle(pathname);

  return (
    <header className="sticky top-0 z-40 h-16 bg-background/68 backdrop-blur-2xl border-b border-border/80 flex items-center justify-between px-4 md:px-8">
      <div className="flex items-center gap-3 min-w-0">
        {/* Hamburger — visible only on mobile/tablet */}
        <button
          onClick={toggle}
          className="lg:hidden w-10 h-10 flex items-center justify-center rounded-xl text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-colors active:scale-95"
          aria-label="Open navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 lg:hidden">
          <BrandMark />
          <span className="font-display font-bold text-base text-text-primary tracking-tight">
            Laxmi Wood Craft
          </span>
        </div>

        <div className="hidden lg:flex items-center gap-2.5 min-w-0">
          <h2 className="font-display font-semibold text-base text-text-primary truncate">
            {pageTitle}
          </h2>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {pathname !== "/dashboard/orders/new" && (
          <Link
            href="/dashboard/orders/new"
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary text-primary-text text-xs font-semibold hover:bg-primary-hover transition-colors active:scale-[0.98]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Order</span>
          </Link>
        )}

        <ThemeToggle />

        <Link
          href="/dashboard/settings"
          className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-raised flex items-center justify-center overflow-hidden transition-colors active:scale-95"
          title="User Settings"
          aria-label="User Settings"
        >
          <User className="w-4 h-4" />
        </Link>
      </div>
    </header>
  );
}
