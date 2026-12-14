"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";

export function ThemeToggle() {
  const { setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Avoid hydration mismatch — render placeholder until client-side
  useEffect(() => setMounted(true), []);
  if (!mounted) {
    return (
      <button
        type="button"
        aria-label="Toggle theme"
        className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl bg-surface-raised border border-border/80 flex items-center justify-center shadow-xs"
      >
        <span className="text-xs">🌓</span>
      </button>
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl bg-surface-raised border border-border/80 flex items-center justify-center hover:bg-surface hover:border-border-focus/40 shadow-xs transition-all active:scale-95"
      title={`Switch to ${isDark ? "light" : "dark"} mode`}
      aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-warning" />
      ) : (
        <Moon className="w-4 h-4 text-text-secondary" />
      )}
    </button>
  );
}
