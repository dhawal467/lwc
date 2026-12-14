import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export type TreasuryAuthResult =
  | {
      ok: true;
      supabase: ReturnType<typeof createClient>;
      user: User;
      role: "admin" | "manager";
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Authenticates the current workshop user and resolves their JWT / public.users role.
 * Enforces LWC's admin (Boss) vs manager (Member) boundary without separate logins.
 */
export async function requireTreasuryAuth(
  requireAdmin = false
): Promise<TreasuryAuthResult> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  let role = user.app_metadata?.role as string | undefined;

  if (role !== "admin" && role !== "manager") {
    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .single();
    if (profile?.role) role = profile.role;
  }

  if (role !== "admin" && role !== "manager") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden: Workshop membership required" },
        { status: 403 }
      ),
    };
  }

  if (requireAdmin && role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden: Admin (Boss) access required" },
        { status: 403 }
      ),
    };
  }

  return { ok: true, supabase, user, role };
}
