"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useTreasuryOverview } from "@/hooks/useTreasury";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { ADMIN_NAV_ITEMS, NAV_SECTIONS, isNavItemActive } from "@/lib/navigation";

export function BrandMark() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 text-primary"
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="9" fill="currentColor" fillOpacity="0.16" />
      <path
        d="M8 10.5C8 9.67157 8.67157 9 9.5 9H15V23H9.5C8.67157 23 8 22.3284 8 21.5V10.5Z"
        fill="currentColor"
      />
      <path
        d="M17 9H22.5C23.3284 9 24 9.67157 24 10.5V15H17V9Z"
        fill="currentColor"
        fillOpacity="0.68"
      />
      <path
        d="M17 17H24V21.5C24 22.3284 23.3284 23 22.5 23H17V17Z"
        fill="currentColor"
        fillOpacity="0.38"
      />
    </svg>
  );
}

export function Sidebar() {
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
    <aside className="hidden lg:flex fixed inset-y-0 left-0 z-50 w-64 flex-col bg-background/72 backdrop-blur-2xl text-text-primary border-r border-border/80">
      {/* Brand Header */}
      <div className="h-16 flex items-center gap-3 px-5 border-b border-border">
        <BrandMark />
        <div className="min-w-0">
          <h1 className="font-display text-base font-bold text-text-primary leading-tight tracking-tight">
            Laxmi Wood Craft
          </h1>
          <p className="text-[11px] text-text-muted truncate">
            Workshop Operations
          </p>
        </div>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5 custom-scrollbar" aria-label="Sidebar navigation">
        {NAV_SECTIONS.map((section) => (
          <div key={section.category} className="space-y-0.5">
            <p className="px-3 text-xs font-medium text-text-muted mb-1.5">
              {section.category}
            </p>
            {section.items.map((item) => {
              const isActive = isNavItemActive(pathname, item);
              const showAlertBadge =
                item.href === "/dashboard/treasury" && treasuryAlertCount > 0;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "group relative flex items-center justify-between gap-2 px-3 py-2 rounded-xl font-body text-sm transition-colors duration-150 active:scale-[0.98]",
                    isActive
                      ? "bg-surface-raised text-text-primary font-semibold"
                      : "text-text-secondary hover:bg-surface hover:text-text-primary font-medium"
                  )}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-primary" />
                  )}
                  <span className="flex items-center gap-3 min-w-0">
                    <item.icon
                      className={cn(
                        "w-4 h-4 shrink-0 transition-colors",
                        isActive ? "text-primary" : "text-text-muted group-hover:text-text-primary"
                      )}
                    />
                    <span className="truncate">{item.name}</span>
                  </span>
                  {showAlertBadge && (
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-[#991B1B] text-white tabular-nums shrink-0">
                      {treasuryAlertCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}

        {isAdmin && (
          <div className="space-y-0.5 pt-3 border-t border-border">
            <p className="px-3 text-xs font-medium text-text-muted mb-1.5">
              Administration
            </p>
            {ADMIN_NAV_ITEMS.map((item) => {
              const isActive = isNavItemActive(pathname, item);
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "group relative flex items-center gap-3 px-3 py-2 rounded-xl font-body text-sm transition-colors duration-150 active:scale-[0.98]",
                    isActive
                      ? "bg-surface-raised text-text-primary font-semibold"
                      : "text-text-secondary hover:bg-surface hover:text-text-primary font-medium"
                  )}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-primary" />
                  )}
                  <item.icon
                    className={cn(
                      "w-4 h-4 shrink-0 transition-colors",
                      isActive ? "text-primary" : "text-text-muted group-hover:text-text-primary"
                    )}
                  />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </div>
        )}
      </nav>

      {/* Profile Footer */}
      <div className="p-3 border-t border-border/80 mt-auto bg-background/50">
        <div className="flex items-center gap-3 mb-2 px-2.5 py-2 rounded-xl bg-surface/70 border border-border/80">
          <div className="w-8 h-8 rounded-lg bg-primary-soft border border-primary/20 flex items-center justify-center text-primary font-display font-bold text-xs uppercase shrink-0">
            {userName ? userName.charAt(0) : "U"}
          </div>
          <div className="overflow-hidden min-w-0">
            <p className="text-xs font-semibold text-text-primary truncate capitalize">
              {userName || "Workshop User"}
            </p>
            <p className="text-[11px] text-text-muted truncate capitalize">
              {userRole || "staff"}
            </p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 px-3 py-2 text-danger hover:bg-danger-soft rounded-xl transition-colors text-xs font-semibold active:scale-[0.98]"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}
