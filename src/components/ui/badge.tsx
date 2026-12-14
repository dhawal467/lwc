import * as React from "react"
import { cn } from "@/lib/utils"

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "secondary" | "outline"
}

function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-lg px-2.5 py-0.5 text-[11px] font-mono font-semibold uppercase tracking-wider transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30",
        {
          "bg-primary text-primary-text shadow-xs": variant === "default",
          "bg-surface-raised border border-border/80 text-text-secondary": variant === "secondary",
          "border border-border text-text-primary bg-surface/60": variant === "outline"
        },
        className
      )}
      {...props}
    />
  )
}

export { Badge }
