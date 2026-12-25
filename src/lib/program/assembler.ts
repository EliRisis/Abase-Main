// Smart program assembler. Pure and deterministic: no I/O, no clock, no randomness.
//
// Pipeline for every week of the block:
//   1. effective needs   = position base -> phase modifier -> emphasis boost (+ target-date shift, plateau boost)
//   2. session allocation = split the week's N sessions across day templates in proportion to those needs,
//                           with hard floors (a recovery day, a strength split, baseline coverage)
//   3. arrangement        = order the templates over Day 1..N so hard sessions are spaced and the same regions
//                           are not loaded on neighbouring days
//   4. exercise selection = fill every slot from the exercise library by score (needs fit + position fit),
//                           rotating among the top few so weeks differ, never repeating inside a week and
//                           avoiding same-pattern overload on adjacent days and anything the athlete flagged
//   5. fill and balance   = top every day up to a full session, spreading gym volume evenly over muscle groups
//   6. prescription       = sets/reps flex by the ROLE the exercise fills (see prescription.ts)
// A "week" here is one cycle of Day 1..N per track. Nothing is tied to a weekday; the dates used inside are
// only spacing positions within a cycle.
import type {
  ExperienceLevel,
  IntensityLevel,
  LimitationBodyArea,
  LimitationSide,
  ModuleCategory,
  MovementPattern,
  PrescriptionMode,
  TrainingPhase,
} from "../database.types";
import {
  ATTRIBUTES,
  aggregateProfile,
  computeEffectiveProfile,
  emptyVector,
  fitScore,
  normalize,
  type Attribute,
  type AttributeVector,
  type EffectiveProfile,
} from "./attributes";
import {
  addDays,
  IN_SEASON_EVENT_BASE_VOLUME,
  planWeeks,
  programLength,
  type CalendarEvent,
  type DayAdjust,
  type WeekPlan,
} from "./periodization";
import { canDo, EQUIPMENT_KEYS } from "../equipment";
import { estimateMinutes, GYM_BLOCK_SETS, prescribe, type Block, type RolePrescription } from "./prescription";
import { clampDays } from "./schedule";
import { focusLabel } from "./focus";
import { countsAsWork, isArmor, isThrower, MUSCLES, priorityMuscles, TARGETS, workOf, type Muscle } from "./muscles";
import { fitTime, lostWork, muscleVolume, repairCycle, type CoverageContext, type Issue, type PlanDay, type PlanRow } from "./coverage";

export type Intensity = IntensityLevel;
export type Phase = TrainingPhase;

// ------------------------------------------------------------------ inputs
export interface ExerciseInput {
  id: string;
  name: string;
  slug: string;
  attrs: AttributeVector;
  pattern: MovementPattern | null;
  mode: PrescriptionMode;
  loadedAreas: LimitationBodyArea[];
  /** Position ids this drill is limited to. Empty = universal. */
  positionScope: string[];
  rolePrescriptions: Partial<Record<Attribute, RolePrescription>>;
  /** Where it is done: weight room, field, or "either" (mobility and core holds fit any session). */
  setting: "weight_room" | "field" | "either";
  /** Equipment it needs (see lib/equipment). Empty = nothing. */
  requires: string[];
  /** Lowest training level it suits. */
  minLevel: ExperienceLevel;
  /** Muscle groups worked, main one first. */
  muscles: string[];
  /** Coaching role: main, secondary, accessory, primer, core, warmup; field: speed, agility, plyo, skill, conditioning, recovery. */
  tier?: string | null;
  /** The exact movement (bench_press, push_up, ...): at most one per session. */
  subPattern?: string | null;
  /** Core only: anti_extension, anti_rotation, anti_lateral, flexion, rotational_power. */
  coreCategory?: string | null;
  /** Where it can be done: "court" and/or "field". */
  surfaces?: string[];
  /** Ground contacts per rep (plyometrics). */
  contactsPerRep?: number;
  /** Warm-up part: raise, mobilize_lower, activate_upper, potentiate_lower, dynamic, footwork, strides ... */
  warmupRole?: string | null;
}
export interface PhaseConfig {
  sessionsPerWeek: number;
  volumePct: number;
  maxHighIntensity: number;
  maxSessionIntensity: Intensity;
  deloadEvery: number;
}
export interface FixedDay {
  week: number;
  dayNumber: number;
  /** The track this session belongs to (defaults to the template's track). */
  setting?: Track;
  template: TemplateId;
  intensity: Intensity;
  exerciseIds: string[];
  heavyPatterns: MovementPattern[];
  loadedAreas: LimitationBodyArea[];
}
export interface AssembleInput {
  positionId: string;
  /** A second position the athlete plays: its drills are eligible too (needs are blended by the caller). */
  secondaryPositionId?: string | null;
  rotational: boolean;
  phase: Phase;
  level: ExperienceLevel | null;
  base: AttributeVector;
  phaseModifiers: Partial<AttributeVector>;
  emphasis: Attribute[];
  plateau: Attribute[];
  config: PhaseConfig;
  exercises: ExerciseInput[];
  limitations: { area: LimitationBodyArea; side: LimitationSide }[];
  events: CalendarEvent[];
  /** One-line "why this matters for your position" per attribute. */
  notes: Partial<Record<Attribute, string>>;
  /** Date the cycles are counted from (target-date periodization and feedback lightening). */
  startDate: string;
  target: { date: string; event?: string | null } | null;
  weeks?: number;
  deloadCarry?: number;
  /** Bumped to force different rotation picks (e.g. after a plateau). */
  variation?: number;
  fixed?: FixedDay[];
  /** What the athlete plays on: a basketball court or a field. */
  surface?: "court" | "field";
  /** Position and sport slugs, for position-specific training choices. */
  positionSlug?: string;
  sportSlug?: string;
  /** Equipment keys the athlete has. null/undefined = everything. */
  equipment?: readonly string[] | null;
  /** How many days are in each track's cycle. Defaults to the phase's usual number. */
  days?: Partial<Record<Track, number | null>>;
  /** Typical session length; sessions are trimmed (accessory and finisher work first) to fit. */
  sessionMinutes?: number | null;
  /** Feedback-driven lightening of the coming days, with the plain-language reason. */
  lighten?: { mul: number; until: string; reason: string } | null;
}

const LEVEL_RANK: Record<ExperienceLevel, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/** Position, rotational-power, equipment and level eligibility. */
export function eligiblePool(input: AssembleInput): ExerciseInput[] {
  const have = new Set(input.equipment ?? EQUIPMENT_KEYS);
  const level = LEVEL_RANK[input.level ?? "intermediate"];
  const positions = [input.positionId, input.secondaryPositionId].filter((x): x is string => !!x);
  return input.exercises.filter(
    (e) =>
      (e.positionScope.length === 0 || e.positionScope.some((p) => positions.includes(p))) &&
      (e.pattern !== "rotational" || input.rotational) &&
      canDo(e.requires, have) &&
      // a court athlete never gets a drill that needs a field, and a field athlete never gets a court-only version
      (e.surfaces ?? ["court", "field"]).includes(input.surface ?? "field") &&
      LEVEL_RANK[e.minLevel] <= level,
  );
}

// --------------------------------------------------------------- templates
export type TemplateId =
  | "lower_strength"
  | "upper_strength"
  | "full_strength"
  | "gym_power"
  | "power"
  | "speed"
  | "agility"
  | "skill"
  | "conditioning"
  | "aerobic"
  | "recovery";

/** A day is made of one or two separate sessions; recovery days are their own kind. */
export type SessionSetting = "weight_room" | "field" | "recovery";

/** The two tracks a program is made of. Every session belongs to exactly one. */
export type Track = "weight_room" | "field";
/** The self-check (coverage.ts) may move sets only inside these ranges, so a main lift stays a main lift and an accessory stays small. */
export const BALANCE_RANGE: Partial<Record<Block, [number, number]>> = { primer: [2, 4], main: [3, 5], secondary: [3, 4], accessory: [2, 3], core: [2, 3], finisher: [2, 4] };

interface SlotDef {
  block: Block;
  role: Attribute;
  patterns?: MovementPattern[];
  min: number;
  modes?: PrescriptionMode[];
  /** Warm-up safe: not a max-effort or heavy movement. */
  light?: boolean;
  /** Coaching tiers (exercise_tier) that may fill the slot. Untagged exercises never fill a slot that names tiers. */
  tiers?: string[];
  /** Preferred movement planes, best first (h_push, v_pull ...). Relaxed when nothing fits. */
  planes?: string[];
  /**
   * Gym slots: the sub-patterns that may fill it, best first. "a|b" ranks two together, "slug:x" names one exercise.
   * The first entry with something the athlete can do wins, so a slot always trains what it is there for.
   */
  subs?: string[];
  /** The same for throwers, who press at an angle instead of straight overhead. */
  throwerSubs?: string[];
  /** Working sets at full volume. */
  sets?: number;
  /** Only filled when the athlete picked this area as extra focus. */
  focusOnly?: Attribute;
  /** Warm-up only: the warmup_role values that may fill the slot (raise, mobilize_lower, activate_upper ...). */
  warmupRoles?: string[];
}
interface TemplateDef {
  id: TemplateId;
  label: string;
  focus: Attribute;
  intensity: Intensity;
  contrib: Partial<AttributeVector>;
  load: { lower: number; upper: number; cns: number };
  slots: SlotDef[];
  /** Session A, B, C ...: the nth session of this template in a cycle uses variants[n]. */
  variants?: SlotDef[][];
}
const slotsOf = (tpl: TemplateDef, variant: number): SlotDef[] => (tpl.variants ? tpl.variants[variant % tpl.variants.length] : tpl.slots);

// Gym session blocks. Each slot names the movements that may fill it (see SlotDef.subs) and its sets at full volume.
// Only a main-tier exercise can be a main lift, accessories are never heavy compounds, and a primer is a short
// explosive move before the heavy work. Jumps live in the field sessions, so gym power is throws, swings and cleans.
const gym = (block: Block, sets: number, subs: string[], extra: Partial<SlotDef> = {}): SlotDef => ({ block, role: "strength", min: 0, sets, subs, ...extra });
const power = (subs: string[], extra: Partial<SlotDef> = {}): SlotDef => gym("primer", 3, subs, { role: "power", ...extra });
const main = (subs: string[], sets = 4, extra: Partial<SlotDef> = {}) => gym("main", sets, subs, extra);
const second = (subs: string[], sets = 3, extra: Partial<SlotDef> = {}) => gym("secondary", sets, subs, extra);
const extra = (subs: string[], sets = 2) => gym("accessory", sets, subs);
const trunk = (subs: string[], sets = 2) => gym("core", sets, subs);
/** Two sets for a small muscle, right after the warm-up. */
const armor = (sub: string, sets = 2) => gym("warmup", sets, [sub]);

const SQUAT = ["squat_bilateral", "squat_single"];
const HINGE = ["hinge_deadlift", "hinge_rdl", "hinge_bridge"];
const RDL = ["hinge_rdl", "single_leg_rdl", "hinge_bridge"];
const BENCH = ["h_push_bench", "h_push_incline", "h_push_pushup"];
const INCLINE = ["h_push_incline", "h_push_pushup", "h_push_dip", "h_push_bench"];
const PRESS = ["v_push_press", "h_push_incline", "h_push_pushup"];
const OVERHEAD = ["v_push_press", "v_push_landmine", "v_push_pike"];
const LANDMINE = ["v_push_landmine", "v_push_press", "v_push_pike"];
const PULL_UP = ["v_pull_pullup|v_pull_pulldown", "slug:one-arm-dumbbell-row", "h_pull_row"];
const PULLDOWN = ["v_pull_pulldown|v_pull_pullup", "v_pull_pullover", "h_pull_row"];
const ROW = ["h_pull_row", "v_pull_pullover"];
const SPLIT = ["single_leg_split", "single_leg_lunge", "single_leg_stepup"];
const STEP = ["single_leg_stepup", "single_leg_lunge", "single_leg_split", "squat_press"];
const TRICEPS = ["arms_triceps", "slug:close-grip-push-up"];
const ADDUCTOR = ["slug:copenhagen-plank", "single_leg_lateral"];
const LATERAL = ["single_leg_lateral", "slug:copenhagen-plank"];
const LAT_ISO = ["slug:straight-arm-pulldown|slug:band-straight-arm-pulldown", "v_pull_pullover"];
const ANTI_ROTATION = ["core_antirotation_press", "core_lateral_hold", "core_antirotation_row|core_antirotation_dynamic"];
const CARRY = ["core_carry", "core_carry_unilateral", "core_lateral_hold"];
const SIDE_CARRY = ["core_carry_unilateral", "core_lateral_hold"];
const FLEXION = ["core_flexion_dynamic|core_flexion_hang", "core_flexion_curl|core_flexion_hold"];
const ANTI_EXTENSION = ["core_antiextension_dynamic", "core_antiextension_hold"];
/** Rotational power for the positions that rotate (the pool holds none for the others), resisting rotation for the rest. */
const ROTATION = ["core_rotation_throw|core_rotation_chop|core_rotation_landmine|core_rotation_band|core_rotation_dumbbell", "core_antirotation_press|core_antirotation_row", "core_lateral_hold"];
const BIRD_DOG = ["core_antirotation_dynamic", "core_lateral_hold"];
const THROW = ["h_push_throw", "v_push_dynamic", "core_slam"];
const SWING = ["hinge_swing|hinge_clean|hinge_throw", "core_slam", "h_push_throw"];
const SLAM = ["core_slam", "h_push_throw"];
/** An athlete who asked for extra power gets one more explosive move, never fewer muscles. */
const EXTRA_POWER = (subs: string[]) => power(subs, { focusOnly: "power" });

/** A field or court slot filled by what the drill trains: speed, agility, plyo, skill (position-specific) or conditioning. */
const FIELD_TIERS = new Set(["speed", "agility", "plyo", "skill", "conditioning"]);
const fieldSlot = (block: Block, tier: string, role: Attribute): SlotDef => ({ block, role, tiers: [tier], min: 0 });

const TEMPLATE_TRACK: Record<TemplateId, Track> = {
  lower_strength: "weight_room",
  upper_strength: "weight_room",
  full_strength: "weight_room",
  gym_power: "weight_room",
  power: "field",
  speed: "field",
  agility: "field",
  skill: "field",
  conditioning: "field",
  aerobic: "field",
  recovery: "field",
};
const trackOfFixed = (f: FixedDay): Track => f.setting ?? TEMPLATE_TRACK[f.template];
/**
 * Can this exercise be done in that track? Weight-room work is gym only; field work and EVERY plyometric are field;
 * mobility and core holds ("either") ride along with whichever track the session is in.
 */
const fitsTrack = (e: ExerciseInput, track: Track): boolean => (e.pattern === "plyometric" ? track === "field" : e.setting === "either" || e.setting === track);

// RAMP warm-ups: Raise, Mobilize, Activate, Potentiate (gym); raise, dynamic series, footwork, strides (field and court).
const warm = (role: Attribute, ...warmupRoles: string[]): SlotDef => ({ block: "warmup", role, warmupRoles, min: 0 });
const RAISE = warm("conditioning", "raise");
const GYM_WARM_LOWER = [RAISE, warm("mobility", "mobilize_lower"), warm("mobility", "mobilize_full"), warm("coordination", "activate_lower"), warm("coordination", "activate_lower"), warm("power", "potentiate_lower")];
const GYM_WARM_UPPER = [RAISE, warm("mobility", "mobilize_upper"), warm("mobility", "mobilize_full"), warm("coordination", "activate_upper"), warm("coordination", "activate_upper"), warm("power", "potentiate_upper")];
const GYM_WARM_FULL = [RAISE, warm("mobility", "mobilize_lower", "mobilize_full"), warm("mobility", "mobilize_upper"), warm("coordination", "activate_lower"), warm("coordination", "activate_upper"), warm("power", "potentiate_lower")];
const FIELD_WARM = [
  warm("conditioning", "raise"),
  warm("coordination", "dynamic_knees", "dynamic_kicks"),
  warm("coordination", "dynamic_lunge", "dynamic_march", "dynamic_back"),
  warm("coordination", "dynamic_lateral"),
  warm("coordination", "dynamic_skip", "dynamic_ankle"),
  warm("coordination", "footwork_ladder", "footwork_line"),
  warm("speed", "strides_build"),
  warm("power", "strides_pogo"),
];

export const TEMPLATES: Record<TemplateId, TemplateDef> = {
  lower_strength: {
    id: "lower_strength", label: "Lower-Body Strength", focus: "strength", intensity: "high",
    contrib: { strength: 0.7, power: 0.15, mobility: 0.05, coordination: 0.05, conditioning: 0.05 },
    load: { lower: 3, upper: 0, cns: 2 },
    slots: [],
    variants: [
      // 0 Lower A: squat
      [...GYM_WARM_LOWER, armor("single_leg_shin"), armor("hip_flexor"), power(SWING), EXTRA_POWER(SLAM), main(SQUAT), second(RDL), second(STEP), extra(["single_leg_calf"], 3), extra(ADDUCTOR), trunk(ANTI_EXTENSION, 3), trunk(ANTI_ROTATION)],
      // 1 Lower B: hinge
      [...GYM_WARM_LOWER, armor("single_leg_shin"), armor("hip_flexor"), power(["hinge_throw|hinge_swing", "core_slam", "h_push_throw"]), main(HINGE), second(SPLIT), extra(["hinge_curl"], 3), extra(["single_leg_hipabd"]), extra(["single_leg_calf"], 3), trunk(FLEXION, 3), trunk(ROTATION)],
      // 2 Legs A (6 days)
      [...GYM_WARM_LOWER, armor("single_leg_shin"), armor("hip_flexor"), power(SWING), EXTRA_POWER(SLAM), main(SQUAT), second(RDL), second(STEP), extra(["single_leg_calf"], 3), extra(ADDUCTOR, 3), trunk(ANTI_ROTATION)],
      // 3 Legs B (6 days)
      [...GYM_WARM_LOWER, armor("single_leg_shin"), armor("hip_flexor"), power(["hinge_throw|hinge_swing", "core_slam", "h_push_throw"]), main(HINGE), second(SPLIT), extra(["hinge_curl"], 3), extra(["single_leg_hipabd"], 3), extra(["single_leg_calf"], 3), trunk(FLEXION, 3)],
    ],
  },
  upper_strength: {
    id: "upper_strength", label: "Upper-Body Strength", focus: "strength", intensity: "high",
    contrib: { strength: 0.8, coordination: 0.1, mobility: 0.1 },
    load: { lower: 0, upper: 3, cns: 1.5 },
    slots: [],
    variants: [
      // 0 Upper A: chest, mid back, arms
      [...GYM_WARM_UPPER, armor("shoulder_cuff", 3), armor("shoulder_scap"), EXTRA_POWER(THROW), main(BENCH), second(ROW, 4), second(LANDMINE), second(PULLDOWN, 4), extra(TRICEPS), extra(["arms_biceps"]), extra(["h_pull_rear"]), trunk(CARRY, 3)],
      // 1 Upper B: lats, shoulders, chest
      [...GYM_WARM_UPPER, armor("neck_iso"), armor("scap_lower"), power(THROW), main(PULL_UP), second(OVERHEAD, 3, { throwerSubs: LANDMINE }), second(INCLINE, 4), second(ROW), extra(["shoulder_lateral"], 3), extra(["arms_biceps"]), extra(TRICEPS), trunk(BIRD_DOG)],
      // 2 Push A (6 days)
      [...GYM_WARM_UPPER, armor("neck_iso"), armor("shoulder_scap"), EXTRA_POWER(THROW), main(BENCH), second(LANDMINE), extra(["h_push_fly", "h_push_pushup"]), extra(["shoulder_lateral"], 3), extra(TRICEPS, 3), trunk(ANTI_EXTENSION, 3)],
      // 3 Pull A (6 days)
      [...GYM_WARM_UPPER, armor("shoulder_cuff"), armor("scap_lower"), main(PULL_UP), second(ROW), extra(["h_pull_rear"], 3), extra(["arms_biceps"], 3), extra(["back_shrug"]), trunk(SIDE_CARRY)],
      // 4 Push B (6 days)
      [...GYM_WARM_UPPER, armor("neck_iso"), armor("shoulder_scap"), power(THROW), main(PRESS, 4, { throwerSubs: INCLINE }), second(INCLINE, 3, { throwerSubs: LANDMINE }), extra(["shoulder_lateral"]), extra(TRICEPS), extra(["h_pull_rear"]), trunk(ROTATION, 3)],
      // 5 Pull B (6 days)
      [...GYM_WARM_UPPER, armor("shoulder_cuff"), armor("scap_lower"), power(SLAM), main(["h_pull_row"]), second(PULLDOWN), extra(LAT_ISO, 3), extra(["arms_biceps"]), extra(["back_extension"]), trunk(CARRY)],
    ],
  },
  full_strength: {
    id: "full_strength", label: "Full-Body Strength", focus: "strength", intensity: "high",
    contrib: { strength: 0.75, power: 0.1, coordination: 0.05, mobility: 0.1 },
    load: { lower: 2, upper: 2, cns: 2.5 },
    slots: [],
    variants: [
      // 0 Full A: squat and bench
      [...GYM_WARM_FULL, armor("single_leg_shin"), armor("shoulder_scap"), power(SWING), main(SQUAT), main(BENCH), second(PULL_UP, 4), second(["single_leg_rdl", "hinge_rdl", "hinge_bridge"]), extra(["single_leg_calf"], 3), extra(["h_pull_rear"]), extra(TRICEPS), trunk(ANTI_ROTATION, 3)],
      // 1 Full B (3 days): hinge and overhead
      [...GYM_WARM_FULL, armor("neck_iso"), armor("shoulder_cuff", 3), power(THROW), main(HINGE, 3), main(PRESS, 3, { throwerSubs: INCLINE }), second(ROW, 4), second(SPLIT), extra(ADDUCTOR), extra(["arms_biceps"]), trunk(FLEXION), trunk(CARRY)],
      // 2 Full B (2 days): the same with everything the missing third day would have held
      [...GYM_WARM_FULL, armor("neck_iso"), armor("shoulder_cuff"), armor("hip_flexor"), power(THROW), main(HINGE, 3), main(PRESS, 3, { throwerSubs: INCLINE }), second(ROW, 4), second(SPLIT), extra(LATERAL), extra(["arms_biceps"]), extra(["shoulder_lateral"]), trunk(ROTATION), trunk(CARRY, 3)],
      // 3 Full C (3 days): fast and single-leg
      [...GYM_WARM_FULL, armor("scap_lower"), armor("hip_flexor"), power(["hinge_throw|hinge_swing", "core_slam", "h_push_throw"]), power(SLAM), main(SQUAT, 3), main(INCLINE, 3), second(ROW, 4), extra(["hinge_curl"]), extra(["shoulder_lateral"]), extra(["single_leg_hipabd"]), trunk(ROTATION), trunk(BIRD_DOG)],
    ],
  },
  gym_power: {
    id: "gym_power", label: "Power", focus: "power", intensity: "high",
    contrib: { power: 0.6, speed: 0.2, strength: 0.1, coordination: 0.1 },
    load: { lower: 2.5, upper: 1, cns: 3 },
    slots: [],
    variants: [
      // the light middle day of a 5-day cycle: explosive, easy on the legs and on the presses and rows of the day before
      [...GYM_WARM_FULL, armor("neck_iso"), armor("shoulder_cuff"), power(SWING), power(SLAM), main(["hinge_bridge", "hinge_rdl"], 3, { role: "power" }), extra(["h_push_pushup", "h_push_dip", "h_push_fly"]), extra(["h_pull_rear"], 3), extra(LATERAL), extra(["arms_forearm"]), trunk(ROTATION), trunk(SIDE_CARRY)],
    ],
  },
  power: {
    id: "power", label: "Power & Plyos", focus: "power", intensity: "high",
    contrib: { power: 0.6, speed: 0.2, strength: 0.1, coordination: 0.1 },
    load: { lower: 2.5, upper: 1, cns: 3 },
    // plyometrics lead; one acceleration drill and a position drill round it out
    slots: [...FIELD_WARM, fieldSlot("main", "plyo", "power"), fieldSlot("main", "plyo", "power"), fieldSlot("secondary", "speed", "speed"), fieldSlot("secondary", "plyo", "power"), fieldSlot("accessory", "skill", "coordination"), fieldSlot("finisher", "conditioning", "conditioning")],
  },
  speed: {
    id: "speed", label: "Speed & Acceleration", focus: "speed", intensity: "high",
    contrib: { speed: 0.65, power: 0.15, coordination: 0.1, agility: 0.1 },
    load: { lower: 3, upper: 0, cns: 3 },
    slots: [...FIELD_WARM, fieldSlot("main", "speed", "speed"), fieldSlot("main", "speed", "speed"), fieldSlot("secondary", "plyo", "power"), fieldSlot("secondary", "plyo", "power"), fieldSlot("accessory", "skill", "coordination"), fieldSlot("finisher", "conditioning", "conditioning")],
  },
  agility: {
    id: "agility", label: "Agility & Change of Direction", focus: "agility", intensity: "high",
    contrib: { agility: 0.55, coordination: 0.3, speed: 0.1, conditioning: 0.05 },
    load: { lower: 2.5, upper: 0, cns: 2.5 },
    slots: [...FIELD_WARM, fieldSlot("main", "agility", "agility"), fieldSlot("main", "agility", "agility"), fieldSlot("secondary", "plyo", "agility"), fieldSlot("secondary", "plyo", "agility"), fieldSlot("accessory", "skill", "coordination"), fieldSlot("finisher", "conditioning", "conditioning")],
  },
  skill: {
    id: "skill", label: "Position Skills & Coordination", focus: "coordination", intensity: "moderate",
    contrib: { coordination: 0.6, agility: 0.15, power: 0.15, mobility: 0.1 },
    load: { lower: 1, upper: 1, cns: 1.5 },
    slots: [...FIELD_WARM, fieldSlot("main", "agility", "agility"), fieldSlot("secondary", "plyo", "coordination"), fieldSlot("accessory", "skill", "coordination"), fieldSlot("accessory", "skill", "coordination"), fieldSlot("finisher", "conditioning", "conditioning")],
  },
  conditioning: {
    id: "conditioning", label: "Conditioning", focus: "conditioning", intensity: "moderate",
    contrib: { conditioning: 0.8, speed: 0.1, agility: 0.05, strength: 0.05 },
    load: { lower: 2, upper: 0.5, cns: 1 },
    // one conditioning block; position drills and a change-of-direction drill make it sport conditioning
    slots: [...FIELD_WARM, fieldSlot("main", "conditioning", "conditioning"), fieldSlot("secondary", "agility", "agility"), fieldSlot("accessory", "skill", "coordination"), fieldSlot("accessory", "skill", "coordination")],
  },
  aerobic: {
    id: "aerobic", label: "Easy Aerobic & Mobility", focus: "conditioning", intensity: "low",
    contrib: { conditioning: 0.7, mobility: 0.2, coordination: 0.1 },
    load: { lower: 0.5, upper: 0, cns: 0.2 },
    slots: [
      { block: "warmup", role: "mobility", patterns: ["mobility"], min: 6, light: true },
      { block: "main", role: "conditioning", patterns: ["locomotion"], min: 6, modes: ["steady", "interval"] },
      { block: "secondary", role: "mobility", patterns: ["mobility"], min: 6 },
      { block: "secondary", role: "mobility", patterns: ["mobility"], min: 6 },
    ],
  },
  recovery: {
    id: "recovery", label: "Recovery & Mobility", focus: "mobility", intensity: "low",
    contrib: { mobility: 0.75, coordination: 0.15, conditioning: 0.1 },
    load: { lower: 0, upper: 0, cns: 0.1 },
    slots: [
      { block: "main", role: "mobility", patterns: ["mobility"], min: 7 },
      { block: "main", role: "mobility", patterns: ["mobility"], min: 7 },
      { block: "main", role: "mobility", patterns: ["mobility"], min: 7 },
      { block: "secondary", role: "mobility", patterns: ["mobility"], min: 6 },
      { block: "secondary", role: "mobility", patterns: ["mobility"], min: 6 },
      { block: "secondary", role: "mobility", patterns: ["mobility"], min: 5 },
      { block: "accessory", role: "coordination", patterns: ["core"], min: 4, light: true },
      { block: "accessory", role: "coordination", patterns: ["core"], min: 4, light: true },
    ],
  },
};

const RANK: Record<Intensity, number> = { low: 1, moderate: 2, high: 3 };
const minIntensity = (a: Intensity, b: Intensity | null): Intensity => (b === null ? a : RANK[a] <= RANK[b] ? a : b);

export function legacyCategory(focus: Attribute): ModuleCategory {
  const map: Record<Attribute, ModuleCategory> = {
    speed: "speed_acceleration",
    strength: "strength",
    power: "strength",
    agility: "agility_cod",
    coordination: "position_skill",
    conditioning: "conditioning",
    mobility: "mobility_injury_prevention",
  };
  return map[focus];
}

// ------------------------------------------------------------------ outputs
export interface AssembledExercise {
  exerciseId: string;
  name: string;
  block: Block;
  role: Attribute;
  order: number;
  sets: number;
  reps: string;
  restSeconds: number | null;
  loadPct: number | null;
  rxNote: string | null;
  mode: PrescriptionMode;
  pattern: MovementPattern | null;
  goEasy: boolean;
  /** The track this exercise is done in (always its session's track). */
  setting: Track;
}
export interface AssembledDay {
  weekNumber: number;
  dayNumber: number;
  date: string;
  /** Gym or field: a day is one session in one track. */
  setting: Track;
  template: TemplateId;
  title: string;
  focus: Attribute;
  intensity: Intensity;
  volumePct: number;
  deload: boolean;
  weekMode: WeekPlan["mode"];
  category: ModuleCategory;
  patterns: MovementPattern[];
  attributeProfile: AttributeVector;
  why: string | null;
  estMinutes: number;
  note: string | null;
  exercises: AssembledExercise[];
}
export interface WeekSummary {
  week: number;
  plan: WeekPlan;
  sessions: number;
  templates: TemplateId[];
  profile: EffectiveProfile;
  notes: string[];
}
export interface AssembleResult {
  days: AssembledDay[];
  weeks: number;
  sessionsPerWeek: number;
  summaries: WeekSummary[];
  notes: string[];
}

// ------------------------------------------------------------------ helpers
const LOWER = new Set<MovementPattern>(["squat", "hinge", "single_leg", "plyometric"]);
const OVERLOAD_PATTERNS = new Set<MovementPattern>(["squat", "hinge", "single_leg", "upper_push", "upper_pull", "plyometric"]);

function isHeavy(e: ExerciseInput): boolean {
  return (e.mode === "loaded" && e.attrs.strength >= 6) || (e.mode === "ballistic" && e.attrs.power >= 7) || (e.pattern === "locomotion" && (e.attrs.speed >= 8 || e.attrs.agility >= 8));
}
function isLight(e: ExerciseInput): boolean {
  return e.attrs.power <= 6 && e.attrs.speed <= 7 && e.attrs.conditioning <= 5 && e.mode !== "loaded" && e.mode !== "ballistic";
}
function isLowOk(e: ExerciseInput): boolean {
  return e.attrs.power <= 5 && e.attrs.speed <= 5 && e.attrs.agility <= 6 && e.mode !== "loaded" && e.mode !== "ballistic";
}
function isMaxEffort(e: ExerciseInput): boolean {
  return (e.mode === "ballistic" || e.mode === "loaded") && e.attrs.power >= 9;
}

const uniq = <T,>(xs: T[]) => [...new Set(xs)];

function permutations(items: TemplateId[]): TemplateId[][] {
  const counts = new Map<TemplateId, number>();
  for (const t of items) counts.set(t, (counts.get(t) ?? 0) + 1);
  const keys = [...counts.keys()];
  const out: TemplateId[][] = [];
  const cur: TemplateId[] = [];
  const rec = () => {
    if (cur.length === items.length) { out.push([...cur]); return; }
    for (const k of keys) {
      const left = counts.get(k)!;
      if (!left) continue;
      counts.set(k, left - 1); cur.push(k);
      rec();
      cur.pop(); counts.set(k, left);
    }
  };
  rec();
  return out;
}
function combinations(xs: number[], k: number): number[][] {
  const out: number[][] = [];
  const rec = (start: number, cur: number[]) => {
    if (cur.length === k) { out.push([...cur]); return; }
    for (let i = start; i < xs.length; i++) { cur.push(xs[i]); rec(i + 1, cur); cur.pop(); }
  };
  rec(0, []);
  return out;
}

// --------------------------------------------------------------- allocation
type AllocKey = "strength_day" | "gym_power" | "power" | "speed" | "agility" | "skill" | "conditioning" | "aerobic" | "recovery";
const ALLOC_KEYS: AllocKey[] = ["strength_day", "gym_power", "power", "speed", "agility", "skill", "conditioning", "aerobic", "recovery"];
const ALLOC_CAP: Record<AllocKey, number> = { strength_day: 4, gym_power: 2, power: 2, speed: 2, agility: 2, skill: 2, conditioning: 2, aerobic: 2, recovery: 2 };

function allocContrib(k: AllocKey): Partial<AttributeVector> {
  if (k === "strength_day") {
    const ids: TemplateId[] = ["lower_strength", "upper_strength", "full_strength"];
    const out: Partial<AttributeVector> = {};
    for (const id of ids) for (const a of ATTRIBUTES) out[a] = (out[a] ?? 0) + (TEMPLATES[id].contrib[a] ?? 0) / ids.length;
    return out;
  }
  return TEMPLATES[k as TemplateId].contrib;
}
const CONTRIB = Object.fromEntries(ALLOC_KEYS.map((k) => [k, allocContrib(k)])) as Record<AllocKey, Partial<AttributeVector>>;
type FocusMap = Partial<Record<Attribute, AllocKey>>;
/** Which session type an emphasised area buys, per track (an area the track doesn't train buys nothing there). */
const FOCUS_KEY_BY_TRACK: Record<Track, FocusMap> = {
  weight_room: { strength: "strength_day", power: "gym_power" },
  field: { power: "power", speed: "speed", agility: "agility", coordination: "skill", conditioning: "conditioning" },
};
/** Session types each track may schedule. Post-season (low-intensity only) is easy aerobic work and recovery. */
const TRACK_ALLOWED: Record<Track, (lowOnly: boolean, sessions: number) => AllocKey[]> = {
  // a gym week of 6-7 sessions needs mobility days between the lifting days
  weight_room: (lowOnly, sessions) => (lowOnly ? ["recovery"] : sessions >= 6 ? ["strength_day", "gym_power", "recovery"] : ["strength_day", "gym_power"]),
  field: (lowOnly) => (lowOnly ? ["aerobic", "recovery"] : ["power", "speed", "agility", "skill", "conditioning", "recovery"]),
};
/** Meaningful exposures per week an emphasised area should get (everything else needs 1). */
const EMPHASIS_EXPOSURES = 4;

function allocate(
  N: number,
  demand: AttributeVector,
  opts: { allowed: Set<AllocKey>; fixed: AllocKey[]; minRecovery: number; emphasis: Attribute[]; strong: Set<AllocKey>; focusKey: FocusMap },
): Record<AllocKey, number> {
  const counts = Object.fromEntries(ALLOC_KEYS.map((k) => [k, 0])) as Record<AllocKey, number>;
  for (const f of opts.fixed) counts[f]++;
  const target = emptyVector();
  const powered = ATTRIBUTES.map((a) => Math.pow(demand[a], 1.6));
  const total = powered.reduce((s, v) => s + v, 0);
  ATTRIBUTES.forEach((a, i) => (target[a] = powered[i] / total));

  let placed = opts.fixed.length;
  while (counts.recovery < opts.minRecovery && placed < N && opts.allowed.has("recovery")) {
    counts.recovery++; placed++;
  }
  const errorWith = (k: AllocKey) => {
    counts[k]++;
    let err = 0;
    const n = placed + 1;
    for (const a of ATTRIBUTES) {
      let got = 0;
      for (const j of ALLOC_KEYS) got += counts[j] * (CONTRIB[j][a] ?? 0);
      err += Math.pow(got / n - target[a], 2);
    }
    // a small nudge against stacking the same session type over and over
    err += 0.004 * (counts[k] - 1);
    counts[k]--;
    return err;
  };
  while (placed < N) {
    let best: AllocKey | null = null;
    let bestErr = Infinity;
    for (const k of ALLOC_KEYS) {
      if (!opts.allowed.has(k) || counts[k] >= ALLOC_CAP[k]) continue;
      const e = errorWith(k);
      if (e < bestErr - 1e-12) { best = k; bestErr = e; }
    }
    if (!best) {
      // every allowed type is at its cap: relax the cap on the cheapest one
      best = ALLOC_KEYS.filter((k) => opts.allowed.has(k)).sort((a, b) => errorWith(a) - errorWith(b))[0];
      if (!best) break;
    }
    counts[best]++; placed++;
  }

  // Extra focus buys real training time: an emphasised area gets one more dedicated session
  // (two more in a 6-7 day week), funded by whichever un-emphasised session matches the athlete's
  // needs least. Recovery is never the donor, and a strong position need (>= 7 before any focus)
  // never loses its last dedicated session: focus nudges the week, it doesn't break its balance.
  let extra = N >= 6 ? 2 : N >= 4 ? 1 : 0;
  const emphKeys = new Set(opts.emphasis.map((a) => opts.focusKey[a]).filter((k): k is AllocKey => !!k));
  const alignment = (k: AllocKey) => ATTRIBUTES.reduce((sum, a) => sum + target[a] * (CONTRIB[k][a] ?? 0), 0);
  const fixedCount = (k: AllocKey) => opts.fixed.filter((f) => f === k).length;
  for (const a of [...opts.emphasis].sort((x, y) => demand[y] - demand[x])) {
    if (extra <= 0) break;
    const key = opts.focusKey[a];
    if (!key || !opts.allowed.has(key) || key === "recovery" || counts[key] >= ALLOC_CAP[key]) continue;
    const donor = ALLOC_KEYS.filter((k) => k !== key && k !== "recovery" && !emphKeys.has(k) && opts.allowed.has(k) && counts[k] - fixedCount(k) > 0 && (!opts.strong.has(k) || counts[k] > 1))
      .sort((x, y) => alignment(x) - alignment(y))[0];
    if (!donor) continue;
    counts[donor]--; counts[key]++; extra--;
  }
  return counts;
}

/**
 * The gym week, by number of gym days. Every split trains every muscle group and every movement pattern each cycle:
 * 2-3 days are full-body (A/B/C), 4 is lower/upper twice, 5 adds a power day, 6 doubles the three-day rotation with
 * the alternate main lifts (the second Lower and Upper are the B sessions). Arrangement still spaces the days.
 */
const day = (t: TemplateId, v: number) => ({ t, v });
/** The gym cycle by number of days, in order: which session, and which version of it. Every split trains all 25 muscles. */
const GYM_SPLIT: Record<number, { t: TemplateId; v: number }[]> = {
  2: [day("full_strength", 0), day("full_strength", 2)],
  3: [day("full_strength", 0), day("full_strength", 1), day("full_strength", 3)],
  4: [day("lower_strength", 0), day("upper_strength", 0), day("lower_strength", 1), day("upper_strength", 1)],
  // the hinge day stays two days clear of the hip thrusts on the power day
  5: [day("lower_strength", 0), day("upper_strength", 0), day("gym_power", 0), day("upper_strength", 1), day("lower_strength", 1)],
  // three days that cover everything, then the same three with other main lifts
  6: [day("lower_strength", 2), day("upper_strength", 2), day("upper_strength", 3), day("lower_strength", 3), day("upper_strength", 4), day("upper_strength", 5)],
};
const gymSplit = (days: number) => GYM_SPLIT[Math.max(2, Math.min(6, days))];
/** Which version of a session belongs on this day; a day from an older split falls back to its first version. */
const variantOn = (days: number, dayNumber: number, t: TemplateId): number => {
  const slot = gymSplit(days)[dayNumber - 1];
  return slot?.t === t ? slot.v : 0;
};
/**
 * Field and court days by number of days a week. Linear speed, change of direction, plyometrics, position skill and sport
 * conditioning are all covered from 3 days; every session also carries a position drill. An easy day is labelled Recovery
 * and only appears from 5 days (or when the phase calls for it, which is the low-intensity path).
 */
const FIELD_SPLIT: Record<number, TemplateId[]> = {
  1: ["speed"],
  2: ["speed", "agility"],
  3: ["speed", "agility", "conditioning"],
  4: ["speed", "agility", "power", "conditioning"],
  5: ["speed", "agility", "power", "conditioning", "recovery"],
  6: ["speed", "agility", "power", "skill", "conditioning", "recovery"],
};
export const fieldSplit = (count: number): TemplateId[] => [...FIELD_SPLIT[Math.max(1, Math.min(6, count))]];

/** Expand the abstract strength_day count into concrete templates, honouring already-fixed names. */
function expandStrength(k: number, alreadyNamed: TemplateId[]): TemplateId[] {
  // one full-body day on its own; otherwise lower, upper, full, then a second upper (four upper groups to three lower)
  const split: TemplateId[] = ["lower_strength", "upper_strength", "full_strength", "upper_strength"];
  const wanted: TemplateId[] = k <= 1 ? ["full_strength"] : Array.from({ length: k }, (_, i) => split[i % split.length]);
  const remaining = [...wanted];
  for (const n of alreadyNamed) {
    const i = remaining.indexOf(n);
    if (i >= 0) remaining.splice(i, 1);
  }
  return remaining;
}

// --------------------------------------------------------------- arrangement
interface Placed { off: number; t: TemplateId; i: Intensity }
const INTENSITY_FACTOR: Record<Intensity, number> = { low: 0.1, moderate: 0.6, high: 1 };

function pairCost(a: Placed, b: Placed): number {
  const A = TEMPLATES[a.t].load, B = TEMPLATES[b.t].load;
  const f = INTENSITY_FACTOR[a.i] * INTENSITY_FACTOR[b.i];
  return (A.lower * B.lower * 0.7 + A.upper * B.upper * 0.7 + A.cns * B.cns * 0.5) * f;
}

function arrangementCost(
  placed: Placed[],
  adjust: (off: number) => DayAdjust,
  tail: { t: TemplateId; i: Intensity; dist: number } | null,
  preferFirst: boolean,
): number {
  const p = [...placed].sort((x, y) => x.off - y.off);
  let cost = 0;
  if (tail && p.length > 0) {
    const gap = tail.dist + p[0].off;
    if (gap === 1) cost += pairCost({ off: 0, t: tail.t, i: tail.i }, p[0]);
  }
  if (preferFirst && (p.length === 0 || p[0].off !== 0)) cost += 1.5;
  if (p.length > 1) {
    // cycles repeat, so the last day of this one sits next to the first day of the next one
    const last = p[p.length - 1], first = p[0];
    if (7 - last.off + first.off === 1) cost += 0.8 * pairCost(last, first);
  }
  for (let idx = 0; idx < p.length; idx++) {
    const d = p[idx];
    const def = TEMPLATES[d.t];
    const hard = def.intensity === "high";
    if (hard) cost += adjust(d.off).hardPenalty * INTENSITY_FACTOR[d.i];
    else if (def.intensity === "moderate") cost += adjust(d.off).hardPenalty * 0.3;
    if (preferFirst && d.off === 0 && def.intensity === "low") cost += 3;
    const prev = p[idx - 1];
    if (prev) {
      const gap = d.off - prev.off;
      if (gap === 1) {
        cost += pairCost(prev, d);
        if ((d.t === "speed" || d.t === "power") && prev.i !== "low") cost += 3; // fast work wants fresh legs
        if (TEMPLATES[prev.t].intensity === "high" && def.intensity === "low") cost -= 2; // recovery after a hard day is good
        const before = p[idx - 2];
        if (before && prev.off - before.off === 1 && d.i !== "low" && prev.i !== "low") cost += 4; // three in a row
      } else if (gap === 2) {
        cost += TEMPLATES[prev.t].load.cns * def.load.cns * 0.15 * INTENSITY_FACTOR[prev.i] * INTENSITY_FACTOR[d.i];
      }
    }
  }
  return cost;
}

const arrangeCache = new Map<string, Map<number, TemplateId>>();

function arrange(args: {
  offsets: number[];
  free: TemplateId[];
  fixed: Placed[];
  adjust: (off: number) => DayAdjust;
  adjustSig: string;
  tail: { t: TemplateId; i: Intensity; dist: number } | null;
  preferFirst: boolean;
}): Map<number, TemplateId> {
  const key = JSON.stringify([args.offsets, [...args.free].sort(), args.fixed.map((f) => [f.off, f.t, f.i]), args.adjustSig, args.tail, args.preferFirst]);
  const hit = arrangeCache.get(key);
  if (hit) return new Map(hit);

  const freeOffsets = args.offsets.filter((o) => !args.fixed.some((f) => f.off === o));
  const k = args.free.length;
  let best: Placed[] | null = null;
  let bestCost = Infinity;
  const perms = permutations(args.free);
  for (const subset of combinations(freeOffsets, k)) {
    for (const perm of perms) {
      const placed: Placed[] = [...args.fixed, ...subset.map((off, i) => ({ off, t: perm[i], i: TEMPLATES[perm[i]].intensity }))];
      const c = arrangementCost(placed, args.adjust, args.tail, args.preferFirst);
      if (c < bestCost - 1e-9) { bestCost = c; best = placed; }
    }
  }
  const out = new Map<number, TemplateId>();
  for (const p of best ?? args.fixed) out.set(p.off, p.t);
  if (arrangeCache.size > 4000) arrangeCache.clear();
  arrangeCache.set(key, new Map(out));
  return out;
}

// ---------------------------------------------------------- exercise picking
interface DayItem { e: ExerciseInput; block: Block }
interface LastTrained { date: string; items: { pattern: MovementPattern | null; heavy: boolean; areas: LimitationBodyArea[] }[] }

interface WeekCtx {
  week: number;
  variation: number;
  profile: EffectiveProfile;
  needsShare: AttributeVector;
  limited: Set<LimitationBodyArea>;
  used: Set<string>;
  usedLastWeek: Map<TemplateId, Set<string>>;
  exposure: Record<Attribute, number>;
  daysLeft: number;
  totalDays: number;
  /** The main lift chosen for each (track, template, occurrence, slot) in week 1: reused every later week so load can progress. */
  locks: Map<string, ExerciseInput>;
  /** Ids of every locked main lift so far; other slots steer away from them. */
  lockedIds: Set<string>;
  /** How many times each template has been filled so far this week (so two sessions of one template lock different lifts). */
  tplSeen: Map<TemplateId, number>;
}

/** Same heavy movement pattern as yesterday's main/secondary work: recovery spacing says no. */
function wouldOverload(e: ExerciseInput, last: LastTrained | null, date: string): boolean {
  if (!last || !isHeavy(e) || !e.pattern || !OVERLOAD_PATTERNS.has(e.pattern)) return false;
  const gap = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${last.date}T00:00:00Z`)) / 86_400_000);
  return gap <= 1 && last.items.some((it) => it.heavy && it.pattern === e.pattern);
}

const MIN_SCORE_GAP = 10;
const TOP_K = 3;

function scoreCandidate(
  e: ExerciseInput,
  slot: SlotDef,
  slotIdx: number,
  tpl: TemplateDef,
  ctx: WeekCtx,
  last: LastTrained | null,
  date: string,
  input: AssembleInput,
): number {
  const want = emptyVector();
  for (const a of ATTRIBUTES) want[a] = (a === slot.role ? 0.6 : 0) + 0.4 * ctx.needsShare[a];
  let score = fitScore(e.attrs, want) * 10;
  if (e.positionScope.some((p) => p === input.positionId || p === input.secondaryPositionId)) score += 6;
  for (const a of input.emphasis.slice(0, 2)) score += (e.attrs[a] / 10) * 5; // extra focus tilts every pick a little

  if (slot.planes) {
    const at = slot.planes.findIndex((pl) => planeOf(e) === pl);
    if (at >= 0) score += (slot.planes.length - at) * 10 + (at === 0 ? 14 : 0);
  }
  if (slot.tiers && e.tier === slot.tiers[0]) score += 8;
  if (slot.block === "core" && e.coreCategory) {
    // spread the trunk work: a category not yet trained this week wins, and a rotational athlete always gets rotational power
    if (ctx.used.has(`cat:${e.coreCategory}`)) score -= 22;
    if (e.coreCategory === "rotational_power" && input.rotational && !ctx.used.has("cat:rotational_power")) score += 40;
  }
  score += positionFlavor(e, slot, input);
  if (ctx.lockedIds.has(e.id)) score -= 40;
  const prevWeek = ctx.usedLastWeek.get(tpl.id);
  if (prevWeek?.has(e.id) && slot.block !== "warmup") score -= 14;

  if (slot.block !== "warmup" && slot.block !== "main") {
    const progress = ctx.totalDays <= 1 ? 1 : 1 - ctx.daysLeft / ctx.totalDays;
    const scale = 0.3 + 0.7 * progress;
    for (const a of ATTRIBUTES) if (ctx.exposure[a] === 0 && e.attrs[a] >= 5) score += 12 * scale;
  }
  if (slot.block === "warmup") {
    // spread warm-ups around instead of repeating the same two every day
    if (ctx.used.has(`w:${e.id}`)) score -= 8;
  }

  if (last && slot.block !== "warmup" && (slot.block === "main" || slot.block === "secondary")) {
    const gap = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${last.date}T00:00:00Z`)) / 86_400_000);
    if (gap <= 1 && isHeavy(e)) {
      for (const it of last.items) {
        if (!it.heavy) continue;
        if (e.pattern && it.pattern === e.pattern && OVERLOAD_PATTERNS.has(e.pattern)) score -= 70;
        else if (e.pattern && it.pattern && LOWER.has(e.pattern) && LOWER.has(it.pattern)) score -= 25;
        if (e.loadedAreas.some((a) => it.areas.includes(a))) score -= 12;
      }
    }
  }
  return score;
}

function pickForSlot(
  slot: SlotDef,
  slotIdx: number,
  tpl: TemplateDef,
  intensity: Intensity,
  pool: ExerciseInput[],
  dayUsed: Set<string>,
  ctx: WeekCtx,
  last: LastTrained | null,
  date: string,
  input: AssembleInput,
  session: Track,
  /** Locked main lift: only the clean passes (recovery spacing respected) may use it, else the slot picks freely this week. */
  strictOnly = false,
): { e: ExerciseInput; goEasy: boolean } | null {
  if (slot.subs) return pickBySubs(slot, slotIdx, tpl, intensity, pool, dayUsed, ctx, last, date, input, strictOnly);
  const isWarm = slot.block === "warmup";
  // Try the cleanest option first and relax step by step. Repeating an exercise inside a week is only
  // acceptable for the main lift of a day, warm-ups and low-intensity days; a secondary/accessory slot is
  // skipped rather than duplicated. Exercises that load a flagged area are a last resort, main/secondary
  // slots only, and are prescribed lighter.
  // position drills are few, so they may repeat across a week
  const canReuse = isWarm || slot.block === "main" || intensity === "low" || (slot.block === "accessory" && slot.tiers?.[0] === "skill");
  const canUseLimited = slot.block === "main" || slot.block === "secondary";
  type Pass = { reuse: boolean; patterns: boolean; limited: boolean; minDrop: number; noOverload?: boolean };
  const passes: Pass[] = [
    { reuse: false, patterns: true, limited: false, minDrop: 0, noOverload: true },
    { reuse: false, patterns: false, limited: false, minDrop: 2, noOverload: true },
    // a tiered main lift may repeat a lift from earlier in the week, with recovery spacing still respected
    ...(slot.block === "main" && slot.tiers ? [{ reuse: true, patterns: true, limited: false, minDrop: 0, noOverload: true }] : []),
    ...(canReuse ? [{ reuse: true, patterns: true, limited: false, minDrop: 0 }, { reuse: true, patterns: false, limited: false, minDrop: 2 }] : []),
    // (for a main lift the reuse pass above is tried first, see below)
    ...(canUseLimited ? [{ reuse: false, patterns: true, limited: true, minDrop: 0 }] : []),
    ...(canUseLimited && canReuse ? [{ reuse: true, patterns: true, limited: true, minDrop: 0 }] : []),
    // limited equipment: the closest general exercise beats a gap in the day
    ...(input.equipment ? [{ reuse: false, patterns: false, limited: false, minDrop: 10 }, { reuse: true, patterns: false, limited: false, minDrop: 10 }] : []),
  ];
  // a main lift would rather repeat a lift from earlier in the week than be swapped for the wrong kind of movement
  const ordered = slot.block === "main" && slot.tiers ? [...passes].sort((x, y) => Number(!x.noOverload) - Number(!y.noOverload) || Number(!x.patterns || x.limited) - Number(!y.patterns || y.limited) || passes.indexOf(x) - passes.indexOf(y)) : passes;
  // the preferred movement plane is tried on every clean pass first; only then is it dropped (a thin equipment list has no vertical pull)
  const usable = strictOnly ? ordered.filter((p) => p.noOverload) : ordered;
  // (only the clean passes, recovery spacing respected, are tried with the plane enforced)
  const sequence = [...(slot.planes ? usable.filter((p) => p.patterns && p.noOverload).map((pass) => ({ pass, planesOn: true })) : []), ...usable.map((pass) => ({ pass, planesOn: false }))];
  for (const { pass, planesOn } of sequence) {
    if (planesOn && !pass.patterns) continue;
    const cands: { e: ExerciseInput; score: number }[] = [];
    for (const e of pool) {
      if (dayUsed.has(e.id)) continue;
      if (e.subPattern && dayUsed.has(`sub:${e.subPattern}`)) continue;
      // a field or court day carries at most one athletic core item (bear crawl, mountain climber ...)
      // a field or court day carries at most one athletic core item (bear crawl, mountain climber ...)
      if (session === "field" && !isWarm && e.pattern === "core" && dayUsed.has("athcore")) continue;
      // one core exercise per category per day
      if (slot.block === "core" && e.coreCategory && dayUsed.has(`cat:${e.coreCategory}`)) continue;
      if (!fitsTrack(e, session)) continue;
      // warm-up drills (ladders, skips, strides, activation) belong to the warm-up; only mobility doubles as recovery work
      if (isWarm ? !(e.warmupRole && (!slot.warmupRoles || slot.warmupRoles.includes(e.warmupRole))) && !!slot.warmupRoles : e.tier === "warmup" && !e.warmupRole?.startsWith("mobilize")) continue;
      if (slot.tiers && !(e.tier && tiersFor(slot, pass.patterns).includes(e.tier))) continue;
      // a second heavy axial lift (back squat, deadlift) is never a complement to the main lift of the day
      if (slot.block === "secondary" && e.tier === "main" && e.attrs.strength >= 8 && (e.subPattern === "squat_bilateral" || e.subPattern === "hinge_deadlift")) continue;
      if (planesOn && !slot.planes!.includes(planeOf(e) ?? "")) continue;
      if (!isWarm && !pass.reuse && ctx.used.has(e.id)) continue;
      if (slot.patterns && pass.patterns && !(e.pattern && slot.patterns.includes(e.pattern))) continue;
      if (!pass.patterns && e.pattern) {
        // relaxed picks must stay inside the region this session is meant to load
        if (tpl.load.lower === 0 && LOWER.has(e.pattern)) continue;
        if (tpl.load.upper === 0 && (e.pattern === "upper_push" || e.pattern === "upper_pull")) continue;
      }
      if (!slot.tiers && e.attrs[slot.role] < slot.min - pass.minDrop) continue;
      if (slot.modes && pass.patterns && !slot.modes.includes(e.mode)) continue;
      if (slot.light && !isLight(e)) continue;
      if (intensity === "low" && !isLowOk(e)) continue;
      if (intensity !== "high" && isMaxEffort(e) && !pass.limited) continue;
      const hitsLimit = e.loadedAreas.some((a) => ctx.limited.has(a));
      if (hitsLimit && (!pass.limited || isWarm)) continue;
      if (pass.noOverload && (slot.block === "main" || slot.block === "secondary") && wouldOverload(e, last, date)) continue;
      // heavy plyometrics on back-to-back days are never acceptable, in any block or pass (the day just gets fewer jumps)
      if (e.pattern === "plyometric" && wouldOverload(e, last, date)) continue;
      let score = scoreCandidate(e, slot, slotIdx, tpl, ctx, last, date, input);
      if (hitsLimit) score -= 30;
      cands.push({ e, score });
    }
    if (cands.length === 0) continue;
    // when the preferred plane has a clean candidate it always wins (rotation only varies the choice within a plane)
    if (planesOn && slot.planes!.length > 1) {
      const best = cands.filter((c) => planeOf(c.e) === slot.planes![0]);
      if (best.length > 0) cands.splice(0, cands.length, ...best);
    }
    cands.sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name));
    const top = cands.filter((c) => c.score >= cands[0].score - MIN_SCORE_GAP).slice(0, TOP_K);
    const pick = top[(ctx.week - 1 + slotIdx + ctx.variation) % top.length];
    return { e: pick.e, goEasy: pick.e.loadedAreas.some((a) => ctx.limited.has(a)) };
  }
  return null;
}

const matchesSub = (e: ExerciseInput, entry: string) => entry.split("|").some((s) => (s.startsWith("slug:") ? e.slug === s.slice(5) : e.subPattern === s));

/** May this exercise play this part? A main lift is a main lift, and an accessory is never a heavy compound. */
function tierFits(e: ExerciseInput, slot: SlotDef): boolean {
  switch (slot.block) {
    case "main": return e.tier === "main";
    case "primer": return e.tier === "primer";
    case "secondary": return e.tier === "secondary" || (e.tier === "main" && !(e.attrs.strength >= 8 && (e.subPattern === "squat_bilateral" || e.subPattern === "hinge_deadlift")));
    case "core": return e.tier === "core";
    case "warmup": return isArmor(e) && e.tier === "accessory";
    default: return e.tier === "accessory" || e.tier === "core" || (e.tier === "secondary" && !(e.mode === "loaded" && e.attrs.strength >= 7));
  }
}

/** Fill a gym slot: the first movement on its list the athlete can do, repeating an exercise only when nothing fresh is left. */
function pickBySubs(
  slot: SlotDef, slotIdx: number, tpl: TemplateDef, intensity: Intensity, pool: ExerciseInput[], dayUsed: Set<string>, ctx: WeekCtx,
  last: LastTrained | null, date: string, input: AssembleInput, strictOnly: boolean,
): { e: ExerciseInput; goEasy: boolean } | null {
  const subs = (isThrower(input.positionSlug) && slot.throwerSubs) || slot.subs!;
  const heavy = slot.block === "main" || slot.block === "secondary";
  type Pass = { reuse?: boolean; limited?: boolean; overload?: boolean };
  // a flagged area is loaded only as a last resort, on the big lifts, and then lighter
  const passes: Pass[] = strictOnly
    ? [{ reuse: true }]
    : [{}, { reuse: true }, ...(heavy ? [{ limited: true }, { reuse: true, limited: true }] : []), ...(slot.block === "main" ? [{ reuse: true, overload: true }] : [])];
  for (const pass of passes) {
    for (const entry of subs) {
      const cands: { e: ExerciseInput; score: number }[] = [];
      for (const e of pool) {
        if (!matchesSub(e, entry) || !tierFits(e, slot)) continue;
        if (dayUsed.has(e.id) || (e.subPattern && dayUsed.has(`sub:${e.subPattern}`))) continue;
        if (slot.block === "core" && e.coreCategory && dayUsed.has(`cat:${e.coreCategory}`)) continue;
        if (!fitsTrack(e, "weight_room")) continue;
        if (!pass.reuse && ctx.used.has(e.id)) continue;
        if (intensity === "low" && !isLowOk(e)) continue;
        if (intensity !== "high" && isMaxEffort(e) && !pass.limited) continue;
        const hitsLimit = e.loadedAreas.some((a) => ctx.limited.has(a));
        if (hitsLimit && !pass.limited) continue;
        if (heavy && !pass.overload && wouldOverload(e, last, date)) continue;
        cands.push({ e, score: scoreCandidate(e, slot, slotIdx, tpl, ctx, last, date, input) - (hitsLimit ? 30 : 0) });
      }
      if (cands.length === 0) continue;
      // a hold is the stand-in for athletes without the equipment for a moving accessory
      const moving = slot.block === "accessory" ? cands.filter((c) => c.e.mode !== "hold" || c.e.slug === "copenhagen-plank") : cands;
      const usable = (moving.length > 0 ? moving : cands).sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name));
      const top = usable.filter((c) => c.score >= usable[0].score - MIN_SCORE_GAP).slice(0, TOP_K);
      const pick = top[(ctx.week - 1 + slotIdx + ctx.variation) % top.length];
      return { e: pick.e, goEasy: pick.e.loadedAreas.some((a) => ctx.limited.has(a)) };
    }
  }
  return null;
}

type Role = { e: ExerciseInput; slot: SlotDef; goEasy: boolean; session: Track };

const OVERHEAD_ATHLETES = new Set(["quarterback", "pitcher", "infielder", "outfielder"]);
const SOCCER = new Set(["soccer"]);
/**
 * What a position needs a little more of, as a preference on secondary and accessory picks (never a hard rule):
 * throwers get scapular and rotator-cuff work and a landmine press instead of heavy overhead pressing, linemen get
 * more lower-body and upper-back work, soccer players get hamstring and inner-thigh work.
 */
function positionFlavor(e: ExerciseInput, slot: SlotDef, input: AssembleInput): number {
  if (slot.block !== "secondary" && slot.block !== "accessory") return 0;
  const slug = input.positionSlug ?? "";
  const sub = e.subPattern ?? "";
  let b = 0;
  if (OVERHEAD_ATHLETES.has(slug)) {
    if (sub === "shoulder_cuff" || sub === "h_pull_rear" || sub === "shoulder_scap") b += 10;
    if (sub === "v_push_landmine") b += 12;
    if (sub === "v_push_press" || sub === "v_push_dynamic") b -= 14;
  }
  if (slug === "offensive-lineman") {
    if (sub === "h_pull_rear" || sub === "back_shrug" || sub === "h_pull_row") b += 8;
    if (e.pattern === "hinge" || e.pattern === "squat" || e.pattern === "single_leg") b += 5;
  }
  if (SOCCER.has(input.sportSlug ?? "")) {
    if (sub === "hinge_curl" || sub === "single_leg_lateral" || sub === "single_leg_hipabd") b += 9;
  }
  return b;
}

/** The tiers a slot accepts. A main slot never relaxes; a secondary may borrow an accessory, an accessory a secondary. */
function tiersFor(slot: SlotDef, strict: boolean): string[] {
  const t = slot.tiers ?? [];
  // field tiers (speed, agility, plyo, skill, conditioning) never borrow a gym tier
  if (strict || slot.block === "main" || slot.block === "primer" || slot.block === "core" || t.some((x) => FIELD_TIERS.has(x))) return t;
  return slot.block === "secondary" ? [...t, "accessory"] : [...t, "secondary"];
}

/** The movement plane of a gym exercise: h_push, v_push, h_pull, v_pull, squat, hinge, single_leg, core. */
export function planeOf(e: ExerciseInput): string | null {
  const sp = e.subPattern ?? "";
  for (const k of ["squat", "hinge", "single_leg", "h_push", "v_push", "h_pull", "v_pull"]) if (sp.startsWith(k)) return k;
  if (sp.startsWith("core")) return "core";
  if (sp) return null;
  if (e.pattern === "squat" || e.pattern === "hinge" || e.pattern === "single_leg") return e.pattern;
  if (e.pattern === "core") return "core";
  return null;
}

function fillSlots(tpl: TemplateDef, intensity: Intensity, pool: ExerciseInput[], ctx: WeekCtx, last: LastTrained | null, date: string, input: AssembleInput, session: Track, variant = 0): Role[] {
  const dayUsed = new Set<string>();
  const roles: Role[] = [];
  const seen = variant;
  // a locked main lift belongs to its own session: other slots avoid it so the lock can hold (a soft preference, not a filter,
  // because thin pools would otherwise be forced into repeats)
  ctx.lockedIds = new Set([...ctx.locks.values()].map((e) => e.id));
  slotsOf(tpl, variant).forEach((slot, idx) => {
    // a field or court day finishes with conditioning only when it is not already a hard day (at most one conditioning item)
    if (session === "field" && slot.block === "finisher" && intensity === "high") return;
    if (slot.focusOnly && !input.emphasis.includes(slot.focusOnly)) return;
    // explosive work is only worth doing fresh: an easy session has none
    if (slot.block === "primer" && intensity === "low") return;
    // Main lifts stay the same all block (progressive overload needs the same lift week to week); everything
    // else rotates. If the locked lift can't be used this week (a deload, a limitation, recovery spacing) the
    // slot falls back to a normal pick for that week only and the lock is kept.
    // a core-only slot on a field day that already has its athletic core item stays empty rather than filling with something else
    if (session === "field" && slot.block !== "warmup" && slot.patterns?.length === 1 && slot.patterns[0] === "core" && dayUsed.has("athcore")) return;
    const lockKey = slot.block === "main" ? `${session}:${tpl.id}:${seen}:${idx}` : null;
    const locked = lockKey ? ctx.locks.get(lockKey) : undefined;
    const pick = (locked ? pickForSlot(slot, idx, tpl, intensity, [locked], dayUsed, ctx, last, date, input, session, true) : null) ?? pickForSlot(slot, idx, tpl, intensity, pool, dayUsed, ctx, last, date, input, session);
    if (!pick) return;
    if (lockKey && !locked) ctx.locks.set(lockKey, pick.e);
    dayUsed.add(pick.e.id);
    if (pick.e.subPattern) dayUsed.add(`sub:${pick.e.subPattern}`);
    if (session === "field" && slot.block !== "warmup" && pick.e.pattern === "core") dayUsed.add("athcore");
    if (slot.block === "core" && pick.e.coreCategory) { dayUsed.add(`cat:${pick.e.coreCategory}`); ctx.used.add(`cat:${pick.e.coreCategory}`); }
    roles.push({ e: pick.e, slot, goEasy: pick.goEasy, session });
    if (slot.block === "warmup" && !slot.subs) ctx.used.add(`w:${pick.e.id}`);
    else ctx.used.add(pick.e.id);
    for (const a of ATTRIBUTES) if (pick.e.attrs[a] >= 5) ctx.exposure[a]++;
  });
  return roles;
}

// ------------------------------------------------------------------ main
type WeekDay = { off: number; day: AssembledDay; items: DayItem[] };
interface TrackState { lastTrained: LastTrained | null }

/**
 * Two independent tracks share one week: the Gym track (weight room only) and the Field track (field, court and
 * every plyometric). Each has its own schedule of complete sessions; they may land on the same day or on different
 * days. Each track runs the same allocation -> arrangement -> selection pipeline over its own exercise pool.
 */
export function assembleProgram(input: AssembleInput): AssembleResult {
  const notes: string[] = [];
  const cfg = input.config;
  const count: Record<Track, number> = {
    weight_room: clampDays(input.days?.weight_room ?? cfg.sessionsPerWeek),
    field: clampDays(input.days?.field ?? 3),
  };
  const weeks = input.weeks ?? programLength({ start: input.startDate, target: input.target, deloadEvery: cfg.deloadEvery });
  const plans = planWeeks({ start: input.startDate, weeks, target: input.target, deloadEvery: cfg.deloadEvery, deloadCarry: input.deloadCarry ?? 0 });
  const limited = new Set(input.limitations.map((l) => l.area));

  const fullPool = eligiblePool(input);
  const poolFor: Record<Track, ExerciseInput[]> = {
    weight_room: fullPool.filter((e) => fitsTrack(e, "weight_room")),
    field: fullPool.filter((e) => fitsTrack(e, "field")),
  };
  const horizonEnd = addDays(input.startDate, weeks * 7);
  const hasEvents = input.events.some((e) => e.date >= input.startDate && e.date <= horizonEnd);
  const basePhaseVolume = input.phase === "in_season" && hasEvents ? IN_SEASON_EVENT_BASE_VOLUME : cfg.volumePct;
  if (input.phase === "in_season" && !hasEvents) {
    notes.push("Add your games and practices to the calendar and in-season training will lighten around them instead of using a flat reduction.");
  }

  const days: AssembledDay[] = [];
  const summaries: WeekSummary[] = [];
  const usedLastWeek = new Map<TemplateId, Set<string>>();
  let overdue = new Map<Muscle, number>();
  const mainLocks = new Map<string, ExerciseInput>();
  const state: Record<Track, TrackState> = { weight_room: { lastTrained: null }, field: { lastTrained: null } };
  const lowOnly = cfg.maxSessionIntensity === "low";

  // ---- the repeating cycle: which template is Day 1, Day 2 ... worked out ONCE so every cycle reads the same.
  const offsets: Record<Track, number[]> = { weight_room: slotOffsets(count.weight_room), field: slotOffsets(count.field) };
  const noAdjust = (): DayAdjust => ({ blocked: false, volumeMul: 1, intensityCap: null, hardPenalty: 0, reasons: [] });
  const w1 = plans[0];
  const canonicalBalanced = computeEffectiveProfile({ base: input.base, phaseModifiers: input.phaseModifiers, emphasis: [], periodization: w1.shift, plateau: input.plateau });

  function canonicalTemplates(track: Track, count: number): TemplateId[] {
    if (count <= 0) return [];
    if (track === "field" && !lowOnly) return fieldSplit(count);
    if (track === "weight_room" && !lowOnly) return gymSplit(count).map((s) => s.t);
    const allowed = new Set<AllocKey>(TRACK_ALLOWED[track](lowOnly, count));
    const focusKey = FOCUS_KEY_BY_TRACK[track];
    const strong = new Set<AllocKey>(ATTRIBUTES.filter((a) => canonicalBalanced.values[a] >= 7).map((a) => focusKey[a]).filter((k): k is AllocKey => !!k));
    const counts = allocate(count, canonicalBalanced.demand, { allowed, fixed: [], minRecovery: track === "weight_room" && !lowOnly && count >= 6 ? 2 : 0, emphasis: input.emphasis.slice(0, 2), strong, focusKey });
    const free: TemplateId[] = [];
    for (const k of ALLOC_KEYS) {
      const n = counts[k];
      if (n <= 0) continue;
      if (k === "strength_day") free.push(...expandStrength(n, []));
      else for (let i = 0; i < n; i++) free.push(k as TemplateId);
    }
    return free;
  }
  const gymFree = canonicalTemplates("weight_room", count.weight_room);
  // the gym split is already in training order; only the easy post-season days still need arranging
  const gymOrder = !lowOnly ? new Map(offsets.weight_room.map((o, i) => [o, gymFree[i]])) : arrange({ offsets: offsets.weight_room, free: gymFree, fixed: [], adjust: noAdjust, adjustSig: "canonical-gym", tail: null, preferFirst: false });
  const gymHighOffsets = new Set([...gymOrder].filter(([, t]) => TEMPLATES[t].intensity === "high").map(([o]) => o));
  // Field has its own cycle; where the two line up, it leans away from the gym's hard days.
  const fieldFree = canonicalTemplates("field", count.field);
  const fieldAdjust = (off: number): DayAdjust => {
    const penalty = (gymHighOffsets.has(off) ? 1.5 : 0) + (gymHighOffsets.has(off - 1) || gymHighOffsets.has(off + 1) ? 0.8 : 0);
    return penalty ? { ...noAdjust(), hardPenalty: penalty } : noAdjust();
  };
  const fieldOrder = arrange({ offsets: offsets.field, free: fieldFree, fixed: [], adjust: fieldAdjust, adjustSig: `canonical-field:${[...gymHighOffsets].join(",")}`, tail: null, preferFirst: false });
  const canonicalByTrack: Record<Track, Map<number, TemplateId>> = { weight_room: gymOrder, field: fieldOrder };

  for (const wk of plans) {
    const weekNotes: string[] = [];
    const profile = computeEffectiveProfile({
      base: input.base,
      phaseModifiers: input.phaseModifiers,
      emphasis: input.emphasis,
      periodization: wk.shift,
      plateau: input.plateau,
    });
    const needsShare = normalize(profile.values);
    const exposure = Object.fromEntries(ATTRIBUTES.map((a) => [a, 0])) as Record<Attribute, number>;
    const fixedAll = (input.fixed ?? []).filter((f) => f.week === wk.week);
    // exercises used this week are shared by both tracks so a drill never shows up twice
    const used = new Set(fixedAll.flatMap((f) => f.exerciseIds));
    for (const f of fixedAll) for (const id of f.exerciseIds) {
      const ex = input.exercises.find((x) => x.id === id);
      if (ex) for (const a of ATTRIBUTES) if (ex.attrs[a] >= 5) exposure[a]++;
    }
    const usedThisWeekByTemplate = new Map<TemplateId, Set<string>>();
    const weekDays: WeekDay[] = [];
    const placedCount: Record<Track, number> = { weight_room: 0, field: 0 };
    const templatesByTrack: TemplateId[] = [];

    // The hard-session limit is per athlete, not per track: field sessions only get what the gym left of it.
    let highSoFar = 0;
    for (const track of ["weight_room", "field"] as Track[]) {
      const pool = poolFor[track];
      const fixedForWeek = fixedAll.filter((f) => trackOfFixed(f) === track);
      const offs = offsets[track];
      const offOf = (dayNumber: number) => offs[Math.min(dayNumber, offs.length) - 1];
      const fixedOffsets = new Set(fixedForWeek.map((f) => offOf(f.dayNumber)));
      const canonical = canonicalByTrack[track];
      const template = new Map<number, TemplateId>();
      for (const o of offs) template.set(o, canonical.get(o)!);
      for (const f of fixedForWeek) template.set(offOf(f.dayNumber), f.template);
      const placedOffsets = offs;

      // ---- intensity per day: template baseline -> week/phase cap -> event cap -> high-day budget
      const cap = minIntensity(cfg.maxSessionIntensity, wk.intensityCap);
      const placedDays = placedOffsets.map((off) => ({ off, t: template.get(off)!, fixed: fixedOffsets.has(off) }));
      const demandOf = (t: TemplateId) => profile.demand[TEMPLATES[t].focus];
      const intensity = new Map<number, Intensity>();
      for (const d of placedDays) {
        let i = minIntensity(TEMPLATES[d.t].intensity, cap);
        if (i === "high" && wk.highAllowed && !wk.highAllowed.includes(d.t) && !(d.t === "gym_power" && wk.highAllowed.includes("power"))) i = "moderate";
        intensity.set(d.off, d.fixed ? (fixedForWeek.find((f) => offOf(f.dayNumber) === d.off)?.intensity ?? i) : i);
      }
      // a field week always keeps an easier session (3 field sessions -> at most 2 high)
      const weekCap = Math.min(cfg.maxHighIntensity, wk.maxHigh ?? 99);
      // the gym leaves one hard slot for the field whenever the cap has more than one to give
      const trackBudget = track === "weight_room" ? weekCap - (weekCap >= 2 ? 1 : 0) : weekCap - highSoFar;
      const maxHigh = Math.max(0, Math.min(trackBudget, track === "field" ? Math.max(1, placedDays.length - 1) : 99));
      const highDays = placedDays.filter((d) => intensity.get(d.off) === "high").sort((a, b) => demandOf(template.get(b.off)!) - demandOf(template.get(a.off)!) || a.off - b.off);
      highDays.slice(maxHigh).forEach((d) => { if (!d.fixed) intensity.set(d.off, "moderate"); });
      for (let idx = 1; idx < placedDays.length; idx++) {
        const a = placedDays[idx - 1], b = placedDays[idx];
        if (b.off - a.off === 1 && intensity.get(a.off) === "high" && intensity.get(b.off) === "high" && !b.fixed) intensity.set(b.off, "moderate");
      }
      highSoFar += placedDays.filter((d) => intensity.get(d.off) === "high").length;

      // ---- build this track's sessions chronologically
      const ctx: WeekCtx = {
        week: wk.week,
        variation: input.variation ?? 0,
        profile,
        needsShare,
        limited,
        used,
        usedLastWeek,
        exposure,
        daysLeft: placedDays.filter((d) => !d.fixed).length,
        totalDays: placedDays.filter((d) => !d.fixed).length,
        locks: mainLocks,
        lockedIds: new Set(),
        tplSeen: new Map(),
      };
      for (const d of placedDays) {
        const off = d.off;
        const date = addDays(wk.start, off);
        const dayNumber = offs.indexOf(off) + 1;
        const t = template.get(off)!;
        const tpl = TEMPLATES[t];
        if (d.fixed) {
          const f = fixedForWeek.find((x) => offOf(x.dayNumber) === off)!;
          state[track].lastTrained = { date, items: f.heavyPatterns.map((p) => ({ pattern: p, heavy: true, areas: f.loadedAreas })) };
          continue;
        }
        const dayIntensity = intensity.get(off)!;
        let volume = Math.round(basePhaseVolume * wk.volumeMul);
        if (tpl.intensity === "low") volume = Math.max(60, volume);
        if (input.lighten && date < input.lighten.until && tpl.intensity !== "low") volume = Math.round(volume * input.lighten.mul);
        volume = Math.min(100, Math.max(20, volume));

        const occurrence = track === "weight_room" ? variantOn(offs.length, dayNumber, t) : placedDays.filter((x) => x.t === t && x.off < off).length;
        const roles = fillSlots(tpl, dayIntensity, pool, ctx, state[track].lastTrained, date, input, track, occurrence);
        ctx.daysLeft = Math.max(0, ctx.daysLeft - 1);
        const built = finalizeDay({ week: wk.week, dayNumber, date, tpl, track, dayIntensity, volume, wk, roles, input, level: input.level });
        weekDays.push({ off, day: built.day, items: built.items });
        state[track].lastTrained = {
          date,
          items: roles.filter((r) => r.slot.block === "main" || r.slot.block === "secondary").map((r) => ({ pattern: r.e.pattern, heavy: isHeavy(r.e), areas: r.e.loadedAreas })),
        };
        const set = usedThisWeekByTemplate.get(t) ?? new Set<string>();
        roles.forEach((r) => { if (r.slot.block !== "warmup") set.add(r.e.id); });
        usedThisWeekByTemplate.set(t, set);
      }

      placedCount[track] = placedDays.length;
      templatesByTrack.push(...placedDays.map((d) => template.get(d.off)!));
    }

    // ---- finishers: (1) baseline coverage, nothing is ever left at zero for the week;
    //                   (2) "extra focus": an emphasised area gets extra exposures on top of that baseline.
    // A finisher only joins a session of its own track, so a gym session never picks up field work or the reverse.
    const addFinisher = (a: Attribute, minWeight: number, why: string, slack = 0): boolean => {
      const candidates = weekDays
        .filter((w) => w.day.intensity !== "low" && w.items.filter((i) => i.block === "finisher").length < 1 && (w.day.setting === "weight_room" || !w.items.some((i) => i.e.tier === "conditioning")) && (w.day.setting !== "weight_room" || w.items.filter((i) => i.block !== "warmup").length < 9))
        .sort((x, y) => RANK[x.day.intensity] - RANK[y.day.intensity] || (TEMPLATES[y.day.template].contrib[a] ?? 0) - (TEMPLATES[x.day.template].contrib[a] ?? 0) || x.items.length - y.items.length);
      for (const target of candidates) {
        if (input.sessionMinutes && target.day.estMinutes + 5 > input.sessionMinutes + slack) continue;
        const neighbours = weekDays.filter((w) => w.day.setting === target.day.setting && Math.abs(w.off - target.off) === 1);
        const dayUsed = new Set(target.items.map((i) => i.e.id));
        const options = fullPool
          .filter((e) => fitsTrack(e, target.day.setting) && e.attrs[a] >= minWeight && !used.has(e.id) && !dayUsed.has(e.id) && !e.loadedAreas.some((x) => limited.has(x)))
          .filter((e) => (target.day.setting === "weight_room" ? !!e.tier && ["accessory", "core", "primer"].includes(e.tier) : e.tier === "conditioning"))
          .filter((e) => !e.subPattern || !target.items.some((i) => i.e.subPattern === e.subPattern))
          .filter((e) => !(isHeavy(e) && neighbours.some((n) => n.items.some((i) => isHeavy(i.e) && i.e.pattern === e.pattern && e.pattern && OVERLOAD_PATTERNS.has(e.pattern)))))
          .filter((e) => (target.day.intensity === "high" ? true : !isMaxEffort(e)))
          .sort((x, y) => y.attrs[a] - x.attrs[a] || x.name.localeCompare(y.name));
        const fits = (e: ExerciseInput) => {
          if (!input.sessionMinutes) return true;
          const rx0 = prescribe(e, a, { intensity: target.day.intensity, volumePct: target.day.volumePct, level: input.level, block: "finisher" });
          const total = estimateMinutes([...target.day.exercises.map(rxOf), { mode: e.mode, sets: rx0.sets, reps: rx0.reps }]);
          return total <= input.sessionMinutes + slack;
        };
        const fitting = options.filter(fits);
        const pick = fitting[(wk.week - 1 + (input.variation ?? 0)) % Math.max(1, Math.min(3, fitting.length))];
        if (!pick) continue;
        const rx = prescribe(pick, a, { intensity: target.day.intensity, volumePct: target.day.volumePct, level: input.level, block: "finisher" });
        target.day.exercises.push({
          exerciseId: pick.id, name: pick.name, block: "finisher", role: a, order: target.day.exercises.length, sets: rx.sets, reps: rx.reps,
          restSeconds: rx.restSeconds, loadPct: rx.loadPct, rxNote: rx.note, mode: pick.mode, pattern: pick.pattern, goEasy: false,
          setting: target.day.setting,
        });
        target.items.push({ e: pick, block: "finisher" });
        used.add(pick.id);
        for (const x of ATTRIBUTES) if (pick.attrs[x] >= 5) exposure[x]++;
        target.day.attributeProfile = aggregateProfile(target.day.exercises.map((x) => ({ attrs: input.exercises.find((e) => e.id === x.exerciseId)!.attrs, sets: x.sets })));
        target.day.patterns = uniq(target.day.exercises.map((x) => x.pattern).filter((p): p is MovementPattern => !!p));
        target.day.estMinutes = estimateMinutes(target.day.exercises.map(rxOf));
        weekNotes.push(`Added a short ${a} finisher to ${target.day.title} ${why}.`);
        return true;
      }
      return false;
    };
    // Recount coverage from what actually made it into each session: trimming a session to the
    // athlete's time budget can drop an exercise that was already counted when it was picked.
    for (const a of ATTRIBUTES) exposure[a] = 0;
    const counted = [
      ...weekDays.flatMap((w) => w.items.map((i) => i.e)),
      ...fixedAll.flatMap((f) => f.exerciseIds.map((id) => input.exercises.find((x) => x.id === id)).filter((x): x is ExerciseInput => !!x)),
    ];
    for (const e of counted) for (const a of ATTRIBUTES) if (e.attrs[a] >= 5) exposure[a]++;
    if (!wk.deload && !lowOnly && weekDays.length >= 3) {
      const missing = ATTRIBUTES.filter((a) => exposure[a] === 0).sort((a, b) => profile.demand[b] - profile.demand[a]);
      for (const a of missing) addFinisher(a, 5, `so ${a} is covered this week`, 8);
      for (const a of input.emphasis.slice(0, 2)) {
        // extra focus: at least EMPHASIS_EXPOSURES meaningful exposures to the area, versus 1 for everything else
        let guard = 0;
        while (exposure[a] < EMPHASIS_EXPOSURES && guard++ < 2 && addFinisher(a, 6, `for your extra ${a} focus`));
      }
    }

    // ---- the self-check: every muscle trained, enough, in balance and inside the session length, or repaired until it is
    const gymWeek = weekDays.filter((w) => w.day.setting === "weight_room" && w.day.intensity !== "low");
    if (gymWeek.length > 0) {
      const locked = fixedAll.filter((f) => trackOfFixed(f) === "weight_room" && f.intensity !== "low").map((f) => f.exerciseIds.map((id) => input.exercises.find((x) => x.id === id)).filter((x): x is ExerciseInput => !!x));
      const { left, untrained } = coverMuscles(gymWeek, input, poolFor.weight_room, locked, overdue);
      overdue = new Map(untrained.map((m) => [m, (overdue.get(m) ?? 0) + 1]));
      const short = uniq(left.filter((i) => i.muscle && i.rule.startsWith("muscle.")).map((i) => TARGETS[i.muscle!].label.toLowerCase()));
      if (short.length > 0 && !wk.deload) weekNotes.push(`Less work than planned for ${short.join(", ")}: your session length, equipment or go-easy flags leave too little room.`);
    }
    for (const w of weekDays) retitle(w, input);

    usedLastWeek.clear();
    for (const [k, v] of usedThisWeekByTemplate) usedLastWeek.set(k, v);

    for (const w of weekDays) days.push(w.day);
    summaries.push({
      week: wk.week,
      plan: wk,
      sessions: placedCount.weight_room + placedCount.field,
      templates: templatesByTrack,
      profile,
      notes: [...(wk.note ? [wk.note] : []), ...weekNotes],
    });
  }

  days.sort((a, b) => a.weekNumber - b.weekNumber || (a.setting === b.setting ? a.dayNumber - b.dayNumber : a.setting === "weight_room" ? -1 : 1));
  return { days, weeks, sessionsPerWeek: count.weight_room, summaries, notes };
}

/** Day 1..N spread evenly over a seven-slot cycle, so recovery spacing has something to work with. */
const slotOffsets = (n: number): number[] => Array.from({ length: n }, (_, i) => Math.floor((i * 7) / n));

const rxOf = (x: AssembledExercise) => ({ mode: x.mode, sets: x.sets, reps: x.reps, ...(x.setting === "weight_room" ? { block: x.block } : {}) });

const GYM_ORDER: Block[] = ["warmup", "primer", "main", "secondary", "accessory", "core", "finisher"];
const REGION: Partial<Record<TemplateId, PlanDay["region"]>> = { lower_strength: "lower", upper_strength: "upper" };

/** Run the coverage check over the gym days of a cycle and write the repairs back into them. Returns what is still short or untrained. */
function coverMuscles(gymWeek: WeekDay[], input: AssembleInput, pool: ExerciseInput[], locked: ExerciseInput[][], overdue: ReadonlyMap<Muscle, number>): { left: Issue[]; untrained: Muscle[] } {
  const limited = new Set(input.limitations.map((l) => l.area));
  const volume = Math.max(...gymWeek.map((w) => w.day.volumePct));
  const usable = pool.filter((e) => !e.loadedAreas.some((a) => limited.has(a)));
  const ctx: CoverageContext = {
    pool: usable,
    factor: Math.max(0.5, Math.min(1, volume / 100)),
    priority: priorityMuscles(input.positionSlug),
    rotational: input.rotational,
    thrower: isThrower(input.positionSlug),
    limit: input.sessionMinutes ?? null,
    locked,
    overdue,
  };
  const rowOf = new Map<PlanRow, AssembledExercise>();
  const plan: PlanDay[] = gymWeek.map((w) => ({
    region: REGION[w.day.template] ?? "full",
    rows: w.items.map((it, i) => {
      const x = w.day.exercises[i];
      const row: PlanRow = { e: it.e, block: it.block, sets: x.sets, reps: x.reps };
      rowOf.set(row, x);
      return row;
    }),
  }));
  const rx = (e: ExerciseInput, block: Block, w: WeekDay) => prescribe(e, "strength", { intensity: w.day.intensity, volumePct: w.day.volumePct, level: input.level, block }, e.rolePrescriptions.strength ?? null);
  const left = repairCycle(plan, ctx, (e, block) => rx(e, block, gymWeek[0]).reps);
  gymWeek.forEach((w, i) => {
    // armor follows the warm-up drills it is stored with
    const rank = (r: PlanRow) => GYM_ORDER.indexOf(r.block) * 2 + (r.block === "warmup" && isArmor(r.e) ? 1 : 0);
    const rows = plan[i].rows.map((r, at) => ({ r, at })).sort((a, b) => rank(a.r) - rank(b.r) || a.at - b.at).map(({ r }) => r);
    w.items = rows.map((r) => ({ e: r.e, block: r.block }));
    w.day.exercises = rows.map((r, order) => {
      const x = rowOf.get(r);
      if (x) return { ...x, sets: r.sets, order };
      const p = rx(r.e, r.block, w);
      return {
        exerciseId: r.e.id, name: r.e.name, block: r.block, role: "strength" as const, order, sets: r.sets, reps: p.reps, restSeconds: p.restSeconds,
        loadPct: p.loadPct, rxNote: p.note, mode: r.e.mode, pattern: r.e.pattern, goEasy: false, setting: w.day.setting,
      };
    });
  });
  const { total } = muscleVolume(plan, locked);
  return { left, untrained: MUSCLES.filter((m) => total[m] < 1) };
}

/** Derived values that depend on the finished exercise list. */
function retitle(w: WeekDay, input: AssembleInput) {
  const day = w.day;
  day.title = focusLabel(day.setting, day.exercises.map((x, i) => ({ muscles: w.items[i].e.muscles, role: x.role, block: x.block, sets: x.sets })));
  day.attributeProfile = aggregateProfile(day.exercises.map((x, i) => ({ attrs: w.items[i].e.attrs, sets: x.sets })));
  day.patterns = uniq(day.exercises.map((x) => x.pattern).filter((p): p is MovementPattern => !!p));
  day.estMinutes = estimateMinutes(day.exercises.map(rxOf));
  day.why = input.notes[day.focus] ?? null;
}

/**
 * Rebuild ONE session (e.g. the athlete accepted a lighter swap). Everything else about the
 * program is untouched; exercises already used elsewhere that week are avoided. The session stays in its track.
 */
export function buildSingleSession(
  input: AssembleInput,
  args: { week: number; dayNumber: number; template: TemplateId; track: Track; intensity: Intensity; volumePct: number; usedElsewhere: string[]; note?: string },
): AssembledDay {
  const weeks = Math.max(input.weeks ?? programLength({ start: input.startDate, target: input.target, deloadEvery: input.config.deloadEvery }), args.week);
  const wk = planWeeks({ start: input.startDate, weeks, target: input.target, deloadEvery: input.config.deloadEvery, deloadCarry: input.deloadCarry ?? 0 })[args.week - 1];
  const profile = computeEffectiveProfile({ base: input.base, phaseModifiers: input.phaseModifiers, emphasis: input.emphasis, periodization: wk.shift, plateau: input.plateau });
  const date = addDays(wk.start, 0);
  const pool = eligiblePool(input).filter((e) => fitsTrack(e, args.track));
  const ctx: WeekCtx = {
    week: args.week,
    variation: (input.variation ?? 0) + 1,
    profile,
    needsShare: normalize(profile.values),
    limited: new Set(input.limitations.map((l) => l.area)),
    used: new Set(args.usedElsewhere),
    usedLastWeek: new Map(),
    exposure: Object.fromEntries(ATTRIBUTES.map((a) => [a, 1])) as Record<Attribute, number>,
    daysLeft: 1,
    totalDays: 1,
    locks: new Map(),
    lockedIds: new Set(),
    tplSeen: new Map(),
  };
  const tpl = TEMPLATES[args.template];
  const gymDays = clampDays(input.days?.weight_room ?? input.config.sessionsPerWeek);
  const roles = fillSlots(tpl, args.intensity, pool, ctx, null, date, input, args.track, args.track === "weight_room" ? variantOn(gymDays, args.dayNumber, args.template) : 0);
  const built = finalizeDay({ week: args.week, dayNumber: args.dayNumber, date, tpl, track: args.track, dayIntensity: args.intensity, volume: args.volumePct, wk, roles, input, level: input.level });
  if (input.sessionMinutes && tpl.variants) {
    const plan: PlanDay = { region: REGION[args.template] ?? "full", rows: built.items.map((it, i) => ({ e: it.e, block: it.block, sets: built.day.exercises[i].sets, reps: built.day.exercises[i].reps })) };
    const kept = new Map(plan.rows.map((r, i) => [r, built.day.exercises[i]]));
    const trained = new Set(plan.rows.filter((r) => r.block !== "primer" && countsAsWork(r.block, r.e)).flatMap((r) => workOf(r.e).direct));
    fitTime(plan, input.sessionMinutes, args.volumePct < 100, () => lostWork(trained, plan));
    built.items = plan.rows.map((r) => ({ e: r.e, block: r.block }));
    built.day.exercises = plan.rows.map((r, order) => ({ ...kept.get(r)!, sets: r.sets, order }));
  }
  retitle(built as WeekDay, input);
  const { day } = built;
  if (args.note) day.note = [args.note, day.note].filter(Boolean).join(" ");
  return day;
}

function finalizeDay(args: {
  week: number;
  dayNumber: number;
  date: string;
  tpl: TemplateDef;
  track: Track;
  dayIntensity: Intensity;
  volume: number;
  wk: WeekPlan;
  roles: { e: ExerciseInput; slot: SlotDef; goEasy: boolean; session: Track }[];
  input: AssembleInput;
  level: ExperienceLevel | null;
}): { day: AssembledDay; items: DayItem[] } {
  const { tpl, input } = args;
  let roles = args.roles;
  // Ground contacts per session stay inside the NSCA ranges (beginner 80-100, intermediate 100-120, advanced 120-140): sets come off first.
  const contactCap = args.level === "beginner" ? 100 : args.level === "advanced" ? 140 : 120;
  const capContacts = (out: AssembledExercise[], list: typeof roles) => {
    if (args.track !== "field") return;
    const contacts = (i: number) => (list[i].e.tier === "plyo" ? out[i].sets * Number(/(\d+)/.exec(out[i].reps)?.[1] ?? 1) * (list[i].e.contactsPerRep ?? 1) : 0);
    for (let guard = 0; guard < 40; guard++) {
      const total = out.reduce((sum, _, i) => sum + contacts(i), 0);
      if (total <= contactCap) return;
      const biggest = out.map((_, i) => i).filter((i) => out[i].sets > 1).sort((x, y) => contacts(y) - contacts(x))[0];
      if (biggest === undefined) return;
      out[biggest].sets -= 1;
    }
  };
  const build = (list: typeof roles): AssembledExercise[] => {
    const out = buildRaw(list);
    capContacts(out, list);
    return out;
  };
  const buildRaw = (list: typeof roles): AssembledExercise[] => list.map((r, order) => {
    const rx = prescribe(
      r.e,
      r.slot.role,
      { intensity: args.dayIntensity, volumePct: args.volume, level: args.level, block: r.slot.block, goEasy: r.goEasy, focus: input.emphasis.slice(0, 2).includes(r.slot.role) && !args.wk.deload },
      r.e.rolePrescriptions[r.slot.role] ?? null,
    );
    const cap = args.track === "weight_room" ? GYM_BLOCK_SETS[r.slot.block] : undefined;
    // a main or secondary lift keeps three sets unless the cycle is a deload, a very light one, or the day is low intensity
    const floor = (r.slot.block === "main" || r.slot.block === "secondary") && !args.wk.deload && args.volume >= 60 && args.dayIntensity !== "low" ? 3 : 2;
    if (r.slot.sets) {
      // gym slots carry their own sets; the phase, a lighter cycle or a go-easy flag scale them down
      const range = r.slot.block === "warmup" ? [2, 3] : cap!;
      const plus = input.emphasis.slice(0, 2).includes(r.slot.role) && !args.wk.deload && r.slot.block === "main" ? 1 : 0;
      const scaled = Math.round((r.slot.sets * args.volume) / 100) + plus;
      const own = r.goEasy ? Math.max(1, Math.ceil(scaled / 2)) : Math.max(r.slot.block === "main" ? floor : 2, Math.min(range[1], scaled));
      return {
        exerciseId: r.e.id, name: r.e.name, block: r.slot.block, role: r.slot.role, order,
        sets: own, reps: rx.reps, restSeconds: rx.restSeconds, loadPct: rx.loadPct, rxNote: rx.note,
        mode: r.e.mode, pattern: r.e.pattern, goEasy: r.goEasy, setting: args.track,
      };
    }
    const sets = cap && !r.goEasy ? Math.max(floor, Math.min(cap[1], rx.sets)) : rx.sets;
    return {
      exerciseId: r.e.id, name: r.e.name, block: r.slot.block, role: r.slot.role, order,
      sets, reps: rx.reps, restSeconds: rx.restSeconds, loadPct: rx.loadPct, rxNote: rx.note,
      mode: r.e.mode, pattern: r.e.pattern, goEasy: r.goEasy, setting: args.track,
    };
  });
  let exercises = build(roles);
  const addRamp = (list: AssembledExercise[]) => {
    // the first loaded main lift of a gym day is reached by ramping up, not by starting at working weight
    const main = list.find((x) => x.block === "main");
    if (args.track === "weight_room" && main && main.mode === "loaded" && !main.rxNote?.includes("Ramp up")) main.rxNote = [main.rxNote, "Ramp up: 2 lighter sets first (about 50% then 70% of your working weight)"].filter(Boolean).join(" · ");
  };
  addRamp(exercises);
  const limit = input.sessionMinutes;
  // gym sessions are cut to length by the self-check, which knows what each exercise is there for
  if (limit && !(args.track === "weight_room" && tpl.variants)) {
    // fit the athlete's session length: finisher first, then the primer, an accessory, a core move, secondary work, extra warm-ups.
    // The main lift is never dropped.
    const dropOrder: Block[] = ["finisher", "primer", "accessory", "core", "secondary", "warmup"];
    const minutes = () => estimateMinutes(exercises.map((x) => ({ mode: x.mode, sets: x.sets, reps: x.reps })));
    for (const block of dropOrder) {
      while (minutes() > limit) {
        let same = roles.map((r, i) => ({ r, i })).filter(({ r }) => r.slot.block === block);
        if (block === "warmup") {
          // never below one of each part (raise, a mobilizer or dynamic drill, an activator or footwork drill, potentiation or strides)
          const kept = new Set<string>();
          const part = (r: (typeof roles)[number]) => (r.e.warmupRole ?? "").split("_")[0] || "x";
          const essential = new Set<number>();
          same.forEach(({ r, i }) => { const k = part(r); if (!kept.has(k)) { kept.add(k); essential.add(i); } });
          same = same.filter(({ i }) => !essential.has(i));
        }
        if (same.length === 0) break;
        const drop = same[same.length - 1].i;
        roles = roles.filter((_, i) => i !== drop);
        exercises = build(roles);
        addRamp(exercises);
      }
    }
  }
  const profile = aggregateProfile(roles.map((r, i) => ({ attrs: r.e.attrs, sets: exercises[i].sets })));
  const noteParts: string[] = [];
  if (args.wk.deload) noteParts.push("Lighter cycle: easier on purpose.");
  else if (args.wk.mode === "taper") noteParts.push("Taper: short and sharp.");
  else if (args.wk.mode === "peak") noteParts.push("Peak: turning strength into speed.");
  if (input.lighten && args.date < input.lighten.until && tpl.intensity !== "low") noteParts.push(input.lighten.reason);
  const focus = tpl.focus;
  const day: AssembledDay = {
    weekNumber: args.week,
    dayNumber: args.dayNumber,
    date: args.date,
    setting: args.track,
    template: tpl.id,
    // replaced by the derived focus label once the exercise list is final
    title: tpl.label,
    focus,
    intensity: args.dayIntensity,
    volumePct: args.volume,
    deload: args.wk.deload,
    weekMode: args.wk.mode,
    category: legacyCategory(focus),
    patterns: uniq(exercises.map((x) => x.pattern).filter((p): p is MovementPattern => !!p)),
    attributeProfile: profile,
    why: input.notes[focus] ?? null,
    estMinutes: estimateMinutes(exercises.map(rxOf)),
    note: noteParts.length ? noteParts.join(" ") : null,
    exercises,
  };
  return { day, items: roles.map((r) => ({ e: r.e, block: r.slot.block })) };
}

// -------------------------------------------------------------- validation
export interface Violation { rule: string; detail: string }

export function validateProgram(result: AssembleResult, input: AssembleInput): Violation[] {
  const v: Violation[] = [];
  const byId = new Map(input.exercises.map((e) => [e.id, e]));
  const limited = new Set(input.limitations.map((l) => l.area));
  const cfg = input.config;
  const weeksSeen = uniq(result.days.map((d) => d.weekNumber));
  for (const w of weeksSeen) {
    const wd = result.days.filter((d) => d.weekNumber === w).sort((a, b) => a.date.localeCompare(b.date));
    const summary = result.summaries.find((s) => s.week === w)!;
    const plan = summary.plan;
    const seen = new Map<string, number>();
    for (const d of wd) for (const x of d.exercises) if (!["warmup", "accessory", "primer"].includes(x.block) && !(d.intensity === "low" && x.pattern === "mobility")) seen.set(x.exerciseId, (seen.get(x.exerciseId) ?? 0) + 1);
    // With an area flagged, most of that region's drills are excluded and the remaining pool can be
    // too thin to avoid a repeat; that trade-off is accepted rather than dropping the session.
    // Primers may repeat (there are few) and a core exercise may come back once.
    // (with home or bodyweight gear the gym pool is too thin to never repeat a drill inside a week)
    if (limited.size === 0 && !input.equipment) for (const [id, n] of seen) if (n > (byId.get(id)?.tier === "core" ? 2 : 1)) v.push({ rule: "duplicate-exercise", detail: `week ${w}: ${byId.get(id)?.name} appears ${n}x` });

    if (new Set(wd.map((d) => d.date)).size >= 3 && wd.every((d) => d.intensity === "high")) v.push({ rule: "low-day", detail: `week ${w}: every session is high intensity` });
    const maxHigh = Math.min(cfg.maxHighIntensity, plan.maxHigh ?? 99);
    for (const track of ["weight_room", "field"] as Track[]) {
      const high = wd.filter((d) => d.setting === track && d.intensity === "high");
      if (high.length > Math.min(maxHigh, track === "field" ? Math.max(1, wd.filter((d) => d.setting === "field").length - 1) : 99)) v.push({ rule: "high-cap", detail: `week ${w}: ${high.length} high ${track} days > cap ${maxHigh}` });
    }
    const highAll = wd.filter((d) => d.intensity === "high").length;
    if (highAll > maxHigh) v.push({ rule: "high-cap", detail: `week ${w}: ${highAll} high sessions across gym and field > cap ${maxHigh}` });
    if (plan.deload && wd.some((d) => d.intensity === "high")) v.push({ rule: "deload-has-high", detail: `week ${w}: deload week contains a high-intensity day` });
    if (wd.length >= 3 && !plan.deload && cfg.maxSessionIntensity !== "low") {
      for (const attr of ATTRIBUTES) {
        const covered = wd.some((d) => d.exercises.some((x) => byId.get(x.exerciseId)!.attrs[attr] >= 5));
        if (!covered) v.push({ rule: "coverage-gap", detail: `week ${w}: no exercise with ${attr} >= 5` });
      }
    }
  }
  // spacing is checked across the WHOLE block, per track, including where one week rolls into the next
  const heavyOf = (d: AssembledDay) => d.exercises.filter((x) => (x.block === "main" || x.block === "secondary") && x.pattern && OVERLOAD_PATTERNS.has(x.pattern) && isHeavy(byId.get(x.exerciseId)!));
  for (const track of ["weight_room", "field"] as Track[]) {
    const chrono = result.days.filter((d) => d.setting === track).sort((a, b) => a.date.localeCompare(b.date));
    for (let i = 1; i < chrono.length; i++) {
      const a = chrono[i - 1], b = chrono[i];
      const gap = Math.round((Date.parse(b.date) - Date.parse(a.date)) / 86_400_000);
      if (gap !== 1) continue;
      if (a.intensity === "high" && b.intensity === "high") v.push({ rule: "back-to-back-high", detail: `${track}: ${a.date} ${a.template} then ${b.date} ${b.template}` });
      for (const x of heavyOf(a)) for (const y of heavyOf(b)) if (x.pattern === y.pattern) v.push({ rule: "same-pattern-consecutive", detail: `${x.pattern} loaded heavy on ${a.date} (${x.name}) and ${b.date} (${y.name})` });
    }
  }
  // gym and field are separate tracks: a session holds only its own environment's work, and every plyometric is field
  const seenKeys = new Set<string>();
  for (const d of result.days) {
    const key = `${d.weekNumber}:${d.dayNumber}:${d.setting}`;
    if (seenKeys.has(key)) v.push({ rule: "duplicate-session", detail: `${d.date}: two ${d.setting} sessions on one day` });
    seenKeys.add(key);
    for (const x of d.exercises) {
      const e = byId.get(x.exerciseId)!;
      if (x.setting !== d.setting) v.push({ rule: "setting-mismatch", detail: `${d.date} ${d.title}: ${x.name} is a ${x.setting} exercise in a ${d.setting} session` });
      if (e.pattern === "plyometric" ? d.setting !== "field" : e.setting !== "either" && e.setting !== d.setting) v.push({ rule: "wrong-track", detail: `${d.date} ${d.title}: ${x.name} (${e.setting}) does not belong in the ${d.setting} track` });
    }
    if (!d.exercises.some((x) => x.block !== "warmup")) v.push({ rule: "empty-session", detail: `${d.date} ${d.title}: only warm-ups` });
  }
  // personalization constraints
  const have = new Set(input.equipment ?? EQUIPMENT_KEYS);
  const lvl = LEVEL_RANK[input.level ?? "intermediate"];
  for (const w of weeksSeen) for (const track of ["weight_room", "field"] as Track[]) {
    const want = input.days?.[track];
    const n = result.days.filter((d) => d.weekNumber === w && d.setting === track).length + (input.fixed ?? []).filter((f) => f.week === w && trackOfFixed(f) === track).length;
    if (want && n !== want) v.push({ rule: "day-count", detail: `cycle ${w}: ${n} ${track} days, expected ${want}` });
  }
  for (const d of result.days) {
    if (input.sessionMinutes && d.estMinutes > input.sessionMinutes + 10) v.push({ rule: "session-length", detail: `${d.date} ${d.template} ~${d.estMinutes} min > ${input.sessionMinutes}` });
    for (const x of d.exercises) {
      const e = byId.get(x.exerciseId)!;
      if (!canDo(e.requires, have)) v.push({ rule: "equipment", detail: `${e.name} needs ${e.requires.join(", ")}` });
      if (LEVEL_RANK[e.minLevel] > lvl) v.push({ rule: "level", detail: `${e.name} is ${e.minLevel}-level` });
      if (e.positionScope.length && !e.positionScope.some((p) => p === input.positionId || p === input.secondaryPositionId)) v.push({ rule: "position-scope", detail: `${e.name} is scoped to other positions` });
      if (e.pattern === "rotational" && !input.rotational) v.push({ rule: "rotational", detail: `${e.name} used for a non-rotational position` });
      if (!x.goEasy && e.loadedAreas.some((a) => limited.has(a))) v.push({ rule: "limitation", detail: `${e.name} loads a flagged area without go-easy` });
    }
  }
  return v;
}

