// Where an athlete trains outside the weight room. Basketball trains on a court (about 28 m long), every other sport on a field.
// The internal session type stays "field" everywhere (database, assembler, URLs); only the words shown to people change.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import type { Session } from "./sessions";

export type Surface = "court" | "field";

/** Used where only a sport slug is known (onboarding, before anything is saved). The database column is the source of truth. */
export const surfaceOfSport = (slug: string | null | undefined): Surface => (slug === "basketball" ? "court" : "field");

export const surfaceWord = (s: Surface) => (s === "court" ? "Court" : "Field");

export function sessionShort(s: Surface): Record<Session, string> {
  return { weight_room: "Weight Room", field: surfaceWord(s), recovery: "Recovery" };
}
export function sessionLabel(s: Surface): Record<Session, string> {
  return { weight_room: "Weight Room", field: s === "court" ? "Court & Conditioning" : "Field & Conditioning", recovery: "Recovery" };
}
export function sessionHint(s: Surface): Record<Session, string> {
  return {
    weight_room: "Reps and weight. You need a gym or weights.",
    field: s === "court" ? "Distance, time and rest. Take it to the court." : "Distance, time and rest. Take it outside.",
    recovery: "Mobility and easy movement. Anywhere.",
  };
}

export async function loadSurface(supabase: SupabaseClient<Database>, positionId: string | null | undefined): Promise<Surface> {
  if (!positionId) return "field";
  const { data } = await supabase.from("positions").select("sport:sports(surface)").eq("id", positionId).maybeSingle();
  const sport = data?.sport as unknown as { surface: string } | null;
  return sport?.surface === "court" ? "court" : "field";
}

/** The surface of the signed-in athlete's sport (their profile's sport). */
export async function loadUserSurface(supabase: SupabaseClient<Database>, userId: string): Promise<Surface> {
  const { data } = await supabase.from("profiles").select("sport:sports(surface)").eq("id", userId).maybeSingle();
  const sport = data?.sport as unknown as { surface: string } | null;
  return sport?.surface === "court" ? "court" : "field";
}
