"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Track } from "@/lib/program/schedule";
import { completeDay, goToNextDay, undoCompleteDay } from "@/lib/program/service";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

async function run(track: string, action: typeof completeDay) {
  if (track !== "weight_room" && track !== "field") throw new Error("Unknown track");
  const { supabase, user } = await requireUser();
  const result = await action(supabase, user.id, track as Track);
  if (!result.ok) throw new Error(result.error);
  revalidatePath("/today");
  revalidatePath("/program");
  revalidatePath("/progress");
}

export async function completeDayAction(track: Track) {
  await run(track, completeDay);
}

export async function undoCompleteDayAction(track: Track) {
  await run(track, undoCompleteDay);
}

export async function nextDayAction(track: Track) {
  await run(track, goToNextDay);
}
