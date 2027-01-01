import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import type { Tables } from "@/lib/database.types";

/**
 * The signed-in athlete and their profile. Cached per server render: the (app) and admin layouts and the
 * page inside them all call this, and before it was cached each call cost an Auth round trip plus a
 * profile query.
 */
const requireProfile = cache(async () => {
  const [supabase, user] = await Promise.all([createClient(), getAuthUser()]);

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile) redirect("/login");

  return { supabase, user, profile: profile as Tables<"profiles"> };
});

export async function requireOnboardedProfile() {
  const result = await requireProfile();
  if (!result.profile.onboarded) redirect("/onboarding");
  return result;
}

export async function requireAdminProfile() {
  const result = await requireOnboardedProfile();
  if (result.profile.role !== "admin") redirect("/today");
  return result;
}
