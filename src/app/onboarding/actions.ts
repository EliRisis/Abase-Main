"use server";

import { redirect } from "next/navigation";
import { completeOnboardingSchema } from "@/lib/validations/onboarding";
import { generateProgram } from "@/lib/program/service";
import { createClient } from "@/lib/supabase/server";

export interface OnboardingActionResult {
  error?: string;
}

export async function completeOnboardingAction(
  _prev: OnboardingActionResult,
  formData: FormData,
): Promise<OnboardingActionResult> {
  const parsed = completeOnboardingSchema.safeParse({
    displayName: formData.get("displayName"),
    sportId: formData.get("sportId"),
    positionId: formData.get("positionId"),
    level: formData.get("level"),
    equipment: formData.getAll("equipment"),
    gymDays: formData.get("gymDays"),
    fieldDays: formData.get("fieldDays"),
    emphasis: formData.getAll("emphasis").map(String).filter(Boolean),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      sport_id: parsed.data.sportId,
      position_id: parsed.data.positionId,
      level: parsed.data.level,
      equipment: parsed.data.equipment,
      gym_days: parsed.data.gymDays,
      field_days: parsed.data.fieldDays,
      onboarded: true,
    })
    .eq("id", user.id);

  if (error) {
    return { error: "Couldn't save your profile. Check your connection and try again." };
  }

  // Straight into the athlete's first built program (not a library screen). If building
  // fails for any reason the program page offers the builder form, so nobody is stranded.
  await generateProgram(supabase, user.id, { gymDays: parsed.data.gymDays, fieldDays: parsed.data.fieldDays, emphasis: parsed.data.emphasis });
  redirect("/program?welcome=1");
}
