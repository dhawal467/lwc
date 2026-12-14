import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Archive,
  BadgeDollarSign,
  BookOpen,
  Calendar,
  ClipboardList,
  Columns,
  HardHat,
  Landmark,
  LayoutDashboard,
  PieChart,
  Scale,
  Settings,
  Trash,
  Users,
  Zap,
} from "lucide-react";

export interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean;
}

export interface NavSection {
  category: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    category: "Production",
    items: [
      { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { name: "Kanban Board", href: "/dashboard/kanban", icon: Columns },
      { name: "Delivery Calendar", href: "/dashboard/delivery", icon: Calendar },
    ],
  },
  {
    category: "Orders",
    items: [
      { name: "Orders", href: "/dashboard/orders", icon: ClipboardList },
      { name: "Order Archive", href: "/dashboard/orders/completed", icon: Archive },
    ],
  },
  {
    category: "People",
    items: [
      { name: "Customers", href: "/dashboard/customers", icon: Users },
      { name: "Workers", href: "/dashboard/workers", icon: HardHat },
    ],
  },
  {
    category: "Treasury",
    items: [
      { name: "Treasury Hub", href: "/dashboard/treasury", icon: Landmark, exact: true },
      { name: "Fast Log", href: "/dashboard/treasury/log", icon: Zap },
      { name: "Party Khata", href: "/dashboard/treasury/khata", icon: BookOpen },
      { name: "PDC & EMIs", href: "/dashboard/treasury/calendar", icon: Calendar },
      { name: "Reconcile", href: "/dashboard/treasury/reconcile", icon: Scale },
      { name: "Treasury Reports", href: "/dashboard/treasury/reports", icon: PieChart },
    ],
  },
  {
    category: "Preferences",
    items: [{ name: "Settings", href: "/dashboard/settings", icon: Settings }],
  },
];

export const GENERAL_NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);

export const ADMIN_NAV_ITEMS: NavItem[] = [
  { name: "Finance", href: "/dashboard/finance", icon: BadgeDollarSign },
  { name: "Recycle Bin", href: "/dashboard/orders/recycle-bin", icon: Trash },
  { name: "System Logs", href: "/dashboard/admin/logs", icon: Activity },
];

export const MOBILE_PRIMARY_NAV: NavItem[] = [
  { name: "Home", href: "/dashboard", icon: LayoutDashboard },
  { name: "Kanban", href: "/dashboard/kanban", icon: Columns },
  { name: "Orders", href: "/dashboard/orders", icon: ClipboardList },
  { name: "Workers", href: "/dashboard/workers", icon: HardHat },
];

export function isNavItemActive(pathname: string | null, item: Pick<NavItem, "href" | "exact">): boolean {
  if (!pathname) return false;
  if (pathname === item.href) return true;
  if (item.exact || item.href === "/dashboard") return false;
  return pathname.startsWith(`${item.href}/`);
}
