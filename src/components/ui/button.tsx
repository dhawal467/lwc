import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cn } from "@/lib/utils"

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean
  variant?: "default" | "secondary" | "ghost" | "danger"
  size?: "default" | "sm" | "lg" | "icon" | "icon-sm"
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(
          "inline-flex items-center justify-center rounded-xl text-sm font-body font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
          {
            "bg-primary text-primary-text hover:bg-primary-hover": variant === "default",
            "bg-surface border border-border text-text-primary hover:bg-surface-raised": variant === "secondary",
            "bg-transparent text-text-secondary hover:bg-surface-raised hover:text-text-primary": variant === "ghost",
            "bg-danger-soft text-danger hover:bg-danger hover:text-white": variant === "danger",
            "min-h-[42px] px-4": size === "default",
            "min-h-[36px] px-3.5 text-xs": size === "sm",
            "min-h-[48px] px-6 text-base": size === "lg",
            "h-11 w-11 p-0 shrink-0": size === "icon",
            "h-9 w-9 p-0 shrink-0": size === "icon-sm",
          },
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button }
