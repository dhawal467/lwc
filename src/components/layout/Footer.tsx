import Link from "next/link";

export function Footer() {
  return (
    <footer className="hidden lg:flex items-center justify-between px-8 py-4 border-t border-border/80 bg-background/55 backdrop-blur-xl text-xs text-text-muted">
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1.5 font-medium text-text-secondary">
          <span className="w-1.5 h-1.5 rounded-full bg-success" />
          Laxmi Wood Craft
        </span>
        <span className="text-border">·</span>
        <span>Workshop tracking, QC gates, and frozen monthly wages.</span>
      </div>

      <div className="flex items-center gap-4 font-mono text-[11px]">
        <Link href="/dashboard/kanban" className="hover:text-text-primary transition-colors">
          Kanban
        </Link>
        <Link href="/dashboard/orders" className="hover:text-text-primary transition-colors">
          Orders
        </Link>
        <Link href="/dashboard/workers/payroll" className="hover:text-text-primary transition-colors">
          Payroll
        </Link>
        <Link href="/dashboard/settings" className="hover:text-text-primary transition-colors">
          Settings
        </Link>
      </div>
    </footer>
  );
}
