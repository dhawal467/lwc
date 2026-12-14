"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchJson } from "@/lib/fetch-json";

export interface CurrentUserProfile {
  name?: string;
  role?: string;
}

export function useCurrentUser() {
  const { data } = useQuery<CurrentUserProfile>({
    queryKey: ["current-user"],
    queryFn: () => fetchJson<CurrentUserProfile>("/api/user/me"),
    staleTime: 60_000,
    retry: false,
  });

  return {
    userName: data?.name || "Workshop User",
    userRole: data?.role || "staff",
    isAdmin: data?.role === "admin",
  };
}
