import { z } from "zod";
import { EQUIPMENT_KEYS, type EquipmentKey } from "../equipment";
import { dayCountSchema, generateProgramSchema } from "./program";

export const equipmentSchema = z.array(z.enum(EQUIPMENT_KEYS as [EquipmentKey, ...EquipmentKey[]], "Pick from the list")).transform((a) => [...new Set(a)]);

export const onboardingSchema = z.object({
  displayName: z.string().trim().min(2, "Enter at least 2 characters").max(60),
  sportId: z.string().uuid("Choose a sport"),
  positionId: z.string().uuid("Choose a position"),
  level: z.enum(["beginner", "intermediate", "advanced"], {
    message: "Choose your experience level",
  }),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;

/** Onboarding also asks equipment, gym days, field days and up to two focus areas. */
export const completeOnboardingSchema = onboardingSchema.extend({ equipment: equipmentSchema, gymDays: dayCountSchema, fieldDays: dayCountSchema, emphasis: generateProgramSchema.shape.emphasis });

/** Profile edits add an optional second position (for athletes who play more than one). */
export const profileSchema = onboardingSchema
  .extend({
    secondaryPositionId: z
      .union([z.string().uuid(), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v ? v : null)),
  })
  .refine((d) => d.secondaryPositionId !== d.positionId, { message: "Your second position has to be different from your main one.", path: ["secondaryPositionId"] });
