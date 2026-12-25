export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { FinanceDashboardClient } from "./FinanceDashboardClient";

export default async function FinancePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let role = user.app_metadata?.role as string | undefined;
  if (role !== "admin" && role !== "manager") {
    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .single();
    role = profile?.role;
  }

  if (role !== "admin") {
    redirect("/dashboard");
  }

  return <FinanceDashboardClient />;
}
