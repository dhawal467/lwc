import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { User, LogOut, Moon, Settings } from "lucide-react";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { ProfileNameForm } from "@/components/settings/ProfileNameForm";
import { ProductionTimingSettings } from "@/components/settings/ProductionTimingSettings";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("users")
    .select("full_name, role")
    .eq("id", user.id)
    .single();

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-28 lg:pb-16">
      <div className="space-y-1">
        <h1 className="text-[length:var(--text-hero)] font-display font-bold text-text-primary leading-tight">
          Settings
        </h1>
        <p className="text-sm text-text-secondary">
          Manage your profile, theme, and production stage deadlines.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Card */}
        <Card>
          <CardHeader className="border-b border-border pb-4">
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="w-4 h-4 text-primary" />
              <span>Profile Information</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-5">
            <ProfileNameForm
              initialName={profile?.full_name ?? null}
              userEmail={user.email!}
            />
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-text-muted">
                Email Address
              </p>
              <p className="font-medium text-text-primary mt-0.5">{user.email}</p>
            </div>
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-text-muted">
                Account Role
              </p>
              <div className="mt-1.5">
                <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-primary-soft text-primary border border-primary/15 uppercase tracking-wider">
                  {profile?.role || "Manager"}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Preferences Card */}
        <Card>
          <CardHeader className="border-b border-border/80 pb-4">
            <CardTitle className="text-lg flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-primary-soft border border-primary/15 text-primary flex items-center justify-center shrink-0">
                <Moon className="w-4 h-4" />
              </span>
              <span>Preferences</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-text-primary">Appearance</p>
                <p className="text-xs text-text-secondary">
                  Switch between warm workshop light and dark mode
                </p>
              </div>
              <ThemeToggle />
            </div>

            <div className="pt-4 border-t border-border/80">
              <form action="/auth/signout" method="POST">
                <Button variant="danger" className="w-full gap-2">
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>

        {/* Admin-only: Production Timing Card */}
        {profile?.role === "admin" && (
          <Card className="md:col-span-2">
            <CardHeader className="border-b border-border/80 pb-4">
              <CardTitle className="text-lg flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-primary-soft border border-primary/15 text-primary flex items-center justify-center shrink-0">
                  <Settings className="w-4 h-4" />
                </span>
                <span>Production Timing & Deadlines</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <ProductionTimingSettings />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
