"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LogOut, X, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/layout/Sidebar";
import { useTreasuryOverview } from "@/hooks/useTreasury";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import {
  ADMIN_NAV_ITEMS,
  GENERAL_NAV_ITEMS,
  MOBILE_PRIMARY_NAV,
  isNavItemActive,
} from "@/lib/navigation";

interface DrawerContextValue {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
}

const DrawerContext = createContext<DrawerContextValue>({
  isOpen: false,
  open: () => {},
  close: () => {},
  toggle: () => {},
});

export function useDrawer() {
  return useContext(DrawerContext);
}

export function MobileDrawerProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  return (
    <DrawerContext.Provider
      value={{
        isOpen,
        open: () => setIsOpen(true),
        close: () => setIsOpen(false),
        toggle: () => setIsOpen((p) => !p),
      }}
    >
      {children}
    </DrawerContext.Provider>
  );
}

function DrawerNavLink({
  href,
  icon: Icon,
  name,
  currentPath,
  onClick,
  exact,
  badgeCount = 0,
}: {
  href: string;
  icon: React.ElementType;
  name: string;
  currentPath: string | null;
  onClick?: () => void;
  exact?: boolean;
  badgeCount?: number;
}) {
  const isActive = isNavItemActive(currentPath, { href, exact });

  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "flex items-center justify-between gap-3 px-4 min-h-[44px] py-2.5 rounded-xl text-sm font-medium transition-all active:scale-[0.98]",
        isActive
          ? "bg-primary text-white shadow-xs"
          : "text-text-primary hover:bg-surface-raised"
      )}
    >
      <span className="flex items-center gap-3 min-w-0">
        <Icon className="w-5 h-5 shrink-0" />
        <span>{name}</span>
      </span>
      {badgeCount > 0 && (
        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-[#991B1B] text-white tabular-nums shrink-0">
          {badgeCount}
        </span>
      )}
    </Link>
  );
}

export function MobileDrawer() {
  const { isOpen, close } = useDrawer();
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const { isAdmin, userName, userRole } = useCurrentUser();
  const { data: treasuryOverview } = useTreasuryOverview();
  const treasuryAlertCount =
    (treasuryOverview?.alerts?.pendingApprovalCount || 0) +
    (treasuryOverview?.alerts?.shortfallCount || 0);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <>
      <div
        className={cn(
          "lg:hidden fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm transition-opacity duration-300",
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        )}
        onClick={close}
        aria-hidden="true"
      />

      <div
        className={cn(
          "lg:hidden fixed bottom-0 left-0 right-0 z-[70]",
          "bg-surface/95 backdrop-blur-xl border-t border-border shadow-2xl",
          "rounded-t-3xl flex flex-col max-h-[88vh]",
          "transition-transform duration-300 ease-out",
          isOpen ? "translate-y-0" : "translate-y-full"
        )}
      >
        <div className="flex justify-center pt-3 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        <div className="flex items-center justify-between px-5 py-3 shrink-0 border-b border-border/80">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <h2 className="font-display font-bold text-base text-text-primary">Laxmi Wood Craft</h2>
          </div>
          <button
            onClick={close}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-colors active:scale-95"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-3 py-3 space-y-1">
          {GENERAL_NAV_ITEMS.map((item) => (
            <DrawerNavLink
              key={item.href}
              {...item}
              currentPath={pathname}
              onClick={close}
              badgeCount={item.href === "/dashboard/treasury" ? treasuryAlertCount : 0}
            />
          ))}

          {isAdmin && (
            <>
              <div className="pt-4 pb-1 px-4">
                <p className="text-[10px] font-mono uppercase tracking-widest font-bold text-text-muted">
                  Administration
                </p>
              </div>
              {ADMIN_NAV_ITEMS.map((item) => (
                <DrawerNavLink
                  key={item.href}
                  {...item}
                  currentPath={pathname}
                  onClick={close}
                />
              ))}
            </>
          )}
        </div>

        <div className="shrink-0 border-t border-border/80 bg-surface-raised/60 px-4 py-4 space-y-3">
          <div className="flex items-center gap-3 px-1">
            <div className="w-9 h-9 rounded-lg bg-primary-soft flex items-center justify-center text-primary font-display font-bold text-sm shrink-0 border border-primary/20">
              {userName[0]?.toUpperCase() ?? "U"}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text-primary truncate capitalize">{userName}</p>
              <p className="text-[11px] font-mono text-text-muted uppercase tracking-wider">{userRole}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 px-4 min-h-[44px] py-2.5 text-danger hover:bg-danger-soft rounded-xl transition-colors text-sm font-medium active:scale-[0.98]"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  const { toggle } = useDrawer();
  const { data: treasuryOverview } = useTreasuryOverview();
  const treasuryAlertCount =
    (treasuryOverview?.alerts?.pendingApprovalCount || 0) +
    (treasuryOverview?.alerts?.shortfallCount || 0);

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-50 h-16 bg-surface/85 backdrop-blur-xl border-t border-border/80 flex items-stretch justify-around px-1"
    >
      {MOBILE_PRIMARY_NAV.map((item) => {
        const isActive = isNavItemActive(pathname, item);
        return (
          <Link
            key={item.name}
            href={item.href}
            className={cn(
              "relative flex flex-col items-center justify-center flex-1 gap-0.5 text-[10px] font-semibold transition-colors py-2 px-1 active:scale-95",
              isActive ? "text-primary" : "text-text-secondary hover:text-text-primary"
            )}
          >
            {isActive && (
              <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-b-full bg-primary" />
            )}
            <item.icon className={cn("w-5 h-5 transition-transform", isActive && "scale-110")} />
            <span>{item.name}</span>
          </Link>
        );
      })}

      <button
        onClick={toggle}
        className="relative flex flex-col items-center justify-center flex-1 gap-0.5 text-[10px] font-semibold text-text-secondary hover:text-text-primary transition-colors py-2 px-1 active:scale-95"
        aria-label="Open navigation"
      >
        <Menu className="w-5 h-5" />
        <span>More</span>
        {treasuryAlertCount > 0 && (
          <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-mono font-bold bg-[#991B1B] text-white flex items-center justify-center tabular-nums">
            {treasuryAlertCount}
          </span>
        )}
      </button>
    </nav>
  );
}
