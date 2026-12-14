"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { BrandMark } from "@/components/layout/Sidebar";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { AtelierBackdrop } from "@/components/shared/AtelierBackdrop";
import { ArrowRight, ShieldCheck } from "lucide-react";

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      const rawReturnUrl = searchParams.get("returnUrl");
      let safeReturnUrl = "/dashboard";
      if (
        rawReturnUrl &&
        rawReturnUrl.startsWith("/") &&
        !rawReturnUrl.startsWith("//")
      ) {
        safeReturnUrl = rawReturnUrl;
      }

      router.refresh();
      router.push(safeReturnUrl);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <div className="rounded-2xl border border-border/80 bg-surface/82 backdrop-blur-2xl shadow-[var(--shadow-lg),inset_0_1px_0_0_rgba(255,255,255,0.7)] dark:shadow-[var(--shadow-lg),inset_0_1px_0_0_rgba(255,255,255,0.07)] p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3.5 pb-5 border-b border-border/80">
          <BrandMark />
          <div>
            <h2 className="text-xl font-display font-bold text-text-primary leading-tight">
              Workshop Sign In
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Manager and floor team access
            </p>
          </div>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-text-secondary">
              Email address
            </label>
            <Input
              type="email"
              placeholder="manager@laxmiwoodcraft.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
              className="text-base sm:text-sm h-11 rounded-xl bg-surface-raised/80 border-border"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-text-secondary">
              Password
            </label>
            <Input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
              className="text-base sm:text-sm h-11 rounded-xl bg-surface-raised/80 border-border"
            />
          </div>

          {error && (
            <div className="text-danger bg-danger-soft p-3.5 rounded-xl text-sm font-medium border border-danger/25">
              {error}
            </div>
          )}

          <Button
            type="submit"
            variant="default"
            size="lg"
            className="w-full mt-2 gap-2 h-11 rounded-xl text-sm font-semibold"
            disabled={loading}
          >
            <span>{loading ? "Authenticating..." : "Enter Workshop"}</span>
            {!loading && <ArrowRight className="w-4 h-4" />}
          </Button>
        </form>

        <div className="pt-3 border-t border-border/80 flex items-center justify-between text-xs text-text-muted">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-success" />
            Protected by Supabase Auth
          </span>
          <span className="font-mono">v2.0</span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const stages = [
    { name: "Carpentry", detail: "Frame & joinery" },
    { name: "Polish & Finish", detail: "Grain prep & coat" },
    { name: "QC & Dispatch", detail: "Final sign-off" },
  ];

  return (
    <div className="relative min-h-screen bg-background grid grid-cols-1 lg:grid-cols-12">
      {/* Left 6 cols: Full-Bleed Sticky Architectural Photography Stage (Split Stage Direction) */}
      <section className="relative z-10 lg:col-span-6 lg:sticky lg:top-0 lg:h-screen min-h-[380px] sm:min-h-[440px] overflow-hidden bg-[#0B0A09] text-white flex flex-col justify-between p-6 sm:p-10 lg:p-12 border-b lg:border-b-0 lg:border-r border-white/10">
        <img
          src="/images/workshop-atelier.jpg"
          alt="Hand-planed walnut and teak dovetail joinery with brass inlay at Laxmi Wood Craft"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />

        {/* Directional neutral scrim strictly over top & bottom text zones */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/15 to-black/85 pointer-events-none"
        />

        {/* Top Lockup */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-display font-bold text-base tracking-tight text-white">
              Laxmi Wood Craft
            </span>
          </div>
          <span className="text-xs font-mono text-white/65">
            Atelier OS
          </span>
        </div>

        {/* Bottom Editorial Statement over dark slate negative space */}
        <div className="relative z-10 space-y-6 max-w-lg pt-16 lg:pt-0">
          <div className="space-y-3">
            <h1 className="font-display font-bold tracking-tight text-[clamp(2rem,3.6vw,3.15rem)] leading-[1.06] text-white">
              Every custom piece tracked, joint to dispatch.
            </h1>
            <p className="text-sm sm:text-base text-white/75 leading-relaxed">
              Follow Carpentry, Polish, Quality Check, and Dispatch across the workshop floor, scan printable QR job cards, and settle artisan payroll cleanly.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/15">
            {stages.map((stage) => (
              <div key={stage.name} className="space-y-0.5">
                <p className="text-xs sm:text-sm font-semibold text-white">
                  {stage.name}
                </p>
                <p className="text-[11px] text-white/60">
                  {stage.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Right 6 cols: Tactile Calm Atelier Sign-In Column */}
      <section className="relative lg:col-span-6 flex flex-col justify-between p-6 sm:p-10 lg:p-14 overflow-hidden">
        <AtelierBackdrop subtle positioned="absolute" />

        <div className="relative z-10 flex items-center justify-end">
          <ThemeToggle />
        </div>

        <div className="relative z-10 my-auto py-8">
          <Suspense
            fallback={
              <div className="w-full max-w-md mx-auto p-8 border border-border rounded-2xl bg-surface animate-pulse text-center text-text-muted">
                Loading sign in...
              </div>
            }
          >
            <LoginForm />
          </Suspense>
        </div>

        <footer className="relative z-10 pt-4 border-t border-border/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-text-muted">
          <span>Floor Kanban · QR Job Cards · Frozen Payroll</span>
          <span>Laxmi Wood Craft Operations</span>
        </footer>
      </section>
    </div>
  );
}
