"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { equipmentSchema, profileSchema } from "@/lib/validations/onboarding";
import { rebuildProgram } from "@/lib/program/service";
import { createClient } from "@/lib/supabase/server";

export interface ProfileActionResult {
  error?: string;
  success?: boolean;
}

export async function updateProfileAction(
  _prev: ProfileActionResult,
  formData: FormData,
): Promise<ProfileActionResult> {
  const parsed = profileSchema.safeParse({
    displayName: formData.get("displayName"),
    sportId: formData.get("sportId"),
    positionId: formData.get("positionId"),
    level: formData.get("level"),
    secondaryPositionId: formData.get("secondaryPositionId"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const ids = [parsed.data.positionId, parsed.data.secondaryPositionId].filter((x): x is string => !!x);
  const { data: found } = await supabase.from("positions").select("id, sport_id").in("id", ids);
  if ((found ?? []).length !== ids.length || (found ?? []).some((p) => p.sport_id !== parsed.data.sportId)) {
    return { error: "Pick positions from your sport." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      sport_id: parsed.data.sportId,
      position_id: parsed.data.positionId,
      secondary_position_id: parsed.data.secondaryPositionId,
      level: parsed.data.level,
    })
    .eq("id", user.id);

  if (error) {
    return { error: "Couldn't save your profile. Check your connection and try again." };
  }

  revalidatePath("/profile");
  revalidatePath("/dashboard");
  revalidatePath("/program");
  return { success: true };
}

/** Save what the athlete can train with, then re-plan the days still ahead around it. */
export async function updateEquipmentAction(_prev: ProfileActionResult, formData: FormData): Promise<ProfileActionResult> {
  const parsed = equipmentSchema.safeParse(formData.getAll("equipment"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.from("profiles").update({ equipment: parsed.data }).eq("id", user.id);
  if (error) return { error: "Couldn't save your equipment. Check your connection and try again." };

  const { data: running } = await supabase.from("user_programs").select("id").eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (running) {
    const result = await rebuildProgram(supabase, user.id);
    if (!result.ok) return { error: `Saved, but your program couldn't be updated: ${result.error}` };
  }

  revalidatePath("/profile");
  revalidatePath("/today");
  revalidatePath("/program");
  return { success: true };
}
