// The muscles a gym plan has to train: 25 targets in 10 groups. The coarse groups in focus.ts name a day; these prove
// that nothing is hidden inside a group (calves, shins and inner thighs used to count as "Quads" and went untrained).

export type MuscleLevel = "major" | "direct" | "support";
interface Target { label: string; group: string; level: MuscleLevel }

export const TARGETS = {
  chest: { label: "Chest", group: "Chest", level: "major" },
  lats: { label: "Lats", group: "Back", level: "major" },
  mid_back: { label: "Mid back", group: "Back", level: "major" },
  quads: { label: "Quads", group: "Quads", level: "major" },
  hamstrings: { label: "Hamstrings", group: "Hamstrings", level: "major" },
  glutes: { label: "Glutes", group: "Glutes and hips", level: "major" },
  abs: { label: "Abs", group: "Core", level: "major" },
  front_delts: { label: "Front delts", group: "Shoulders", level: "direct" },
  side_delts: { label: "Side delts", group: "Shoulders", level: "direct" },
  rear_delts: { label: "Rear delts", group: "Shoulders", level: "direct" },
  rotator_cuff: { label: "Rotator cuff", group: "Shoulders", level: "direct" },
  biceps: { label: "Biceps", group: "Arms", level: "direct" },
  triceps: { label: "Triceps", group: "Arms", level: "direct" },
  forearms: { label: "Forearms and grip", group: "Arms", level: "direct" },
  obliques: { label: "Obliques", group: "Core", level: "direct" },
  lower_back: { label: "Lower back", group: "Core", level: "direct" },
  side_glutes: { label: "Side glutes", group: "Glutes and hips", level: "direct" },
  adductors: { label: "Inner thighs", group: "Glutes and hips", level: "direct" },
  calves: { label: "Calves", group: "Lower legs", level: "direct" },
  upper_traps: { label: "Upper traps", group: "Back", level: "direct" },
  lower_traps: { label: "Lower traps", group: "Back", level: "support" },
  serratus: { label: "Serratus", group: "Chest", level: "support" },
  hip_flexors: { label: "Hip flexors", group: "Glutes and hips", level: "support" },
  shins: { label: "Shins", group: "Lower legs", level: "support" },
  neck: { label: "Neck", group: "Neck", level: "support" },
} as const satisfies Record<string, Target>;
export type Muscle = keyof typeof TARGETS;
export const MUSCLES = Object.keys(TARGETS) as Muscle[];
export const levelOf = (m: Muscle): MuscleLevel => TARGETS[m].level;

/** direct = the exercise is for this muscle (a full set each); helps = it assists (half a set). */
export interface Work { direct: Muscle[]; helps: Muscle[] }
const w = (direct: Muscle[], helps: Muscle[] = []): Work => ({ direct, helps });

const BY_SUB: Record<string, Work> = {
  // explosive moves: this only says which day they belong to, a power primer never counts as muscle work
  h_push_throw: w(["chest"], ["front_delts", "triceps"]),
  v_push_dynamic: w(["front_delts"], ["triceps", "quads"]),
  hinge_swing: w(["glutes"], ["hamstrings"]),
  hinge_clean: w(["glutes"], ["hamstrings", "upper_traps"]),
  hinge_throw: w(["glutes"], ["hamstrings"]),
  core_slam: w(["abs"], ["lats"]),
  squat_bilateral: w(["quads", "glutes"], ["adductors", "lower_back"]),
  squat_single: w(["quads", "glutes"], ["side_glutes"]),
  squat_press: w(["quads", "glutes"], ["adductors"]),
  squat_isolation: w(["quads"]),
  hinge_deadlift: w(["hamstrings", "glutes"], ["quads", "lower_back", "forearms", "upper_traps"]),
  hinge_rdl: w(["hamstrings", "glutes"], ["lower_back", "forearms"]),
  hinge_bridge: w(["glutes"], ["hamstrings"]),
  hinge_curl: w(["hamstrings"]),
  back_extension: w(["lower_back"], ["glutes", "hamstrings"]),
  single_leg_split: w(["quads", "glutes"], ["side_glutes", "adductors"]),
  single_leg_lunge: w(["quads", "glutes"], ["side_glutes", "adductors"]),
  single_leg_stepup: w(["quads", "glutes"], ["side_glutes"]),
  single_leg_rdl: w(["hamstrings", "glutes"], ["side_glutes", "lower_back", "forearms"]),
  single_leg_lateral: w(["adductors"], ["glutes", "quads", "side_glutes"]),
  single_leg_hipabd: w(["side_glutes"]),
  single_leg_calf: w(["calves"]),
  single_leg_shin: w(["shins"]),
  single_leg_balance: w([], ["calves", "side_glutes"]),
  h_push_bench: w(["chest"], ["front_delts", "triceps"]),
  h_push_incline: w(["chest", "front_delts"], ["triceps"]),
  h_push_pushup: w(["chest"], ["front_delts", "triceps", "serratus", "abs"]),
  h_push_dip: w(["chest"], ["triceps", "front_delts"]),
  h_push_fly: w(["chest"], ["front_delts"]),
  v_push_press: w(["front_delts"], ["side_delts", "triceps", "upper_traps", "serratus"]),
  v_push_pike: w(["front_delts"], ["side_delts", "triceps", "serratus"]),
  v_push_landmine: w(["front_delts"], ["chest", "triceps", "serratus"]),
  h_pull_row: w(["mid_back"], ["lats", "biceps", "rear_delts"]),
  h_pull_rear: w(["rear_delts"], ["mid_back", "lower_traps"]),
  v_pull_pullup: w(["lats"], ["biceps", "mid_back", "forearms", "lower_traps"]),
  v_pull_pulldown: w(["lats"], ["biceps", "mid_back", "lower_traps"]),
  v_pull_pullover: w(["lats"], ["chest"]),
  arms_biceps: w(["biceps"], ["forearms"]),
  arms_triceps: w(["triceps"]),
  arms_forearm: w(["forearms"]),
  shoulder_lateral: w(["side_delts"], ["upper_traps"]),
  shoulder_cuff: w(["rotator_cuff"], ["rear_delts"]),
  shoulder_scap: w(["serratus"], ["lower_traps"]),
  scap_lower: w(["lower_traps"], ["rear_delts"]),
  back_shrug: w(["upper_traps"], ["forearms"]),
  neck_iso: w(["neck"]),
  hip_flexor: w(["hip_flexors"], ["abs"]),
  carry_sled: w(["quads"], ["glutes", "calves"]),
  core_antiextension_dynamic: w(["abs"], ["hip_flexors"]),
  core_antiextension_hold: w(["abs"], ["obliques"]),
  core_antirotation_press: w(["obliques", "abs"]),
  core_antirotation_dynamic: w(["abs", "lower_back"], ["glutes"]),
  core_antirotation_row: w(["abs"], ["obliques", "mid_back"]),
  core_lateral_hold: w(["obliques"], ["side_glutes"]),
  core_carry: w(["forearms", "upper_traps"], ["abs"]),
  core_carry_unilateral: w(["obliques", "forearms"], ["upper_traps", "abs"]),
  core_flexion_dynamic: w(["abs", "hip_flexors"], ["forearms", "obliques"]),
  core_flexion_hang: w(["abs", "hip_flexors"], ["forearms", "obliques"]),
  core_flexion_hold: w(["abs"], ["hip_flexors"]),
  core_flexion_curl: w(["abs"], ["hip_flexors"]),
  core_rotation_chop: w(["obliques", "abs"]),
  core_rotation_band: w(["obliques", "abs"]),
  core_rotation_dumbbell: w(["obliques", "abs"]),
  core_rotation_landmine: w(["obliques", "abs"], ["front_delts"]),
  core_rotation_throw: w(["obliques", "abs"]),
  core_getup: w(["abs", "obliques"], ["front_delts"]),
};

/** Exercises that differ from the rest of their sub-pattern. */
const BY_SLUG: Record<string, Work> = {
  "one-arm-dumbbell-row": w(["lats", "mid_back"], ["biceps", "rear_delts", "forearms"]),
  "barbell-row": w(["mid_back", "lats"], ["biceps", "rear_delts", "lower_back", "forearms"]),
  "seated-cable-row": w(["mid_back"], ["lats", "biceps", "rear_delts"]),
  "straight-arm-pulldown": w(["lats"], ["abs"]),
  "band-straight-arm-pulldown": w(["lats"], ["abs"]),
  "close-grip-push-up": w(["triceps"], ["chest", "front_delts", "serratus"]),
  "face-pull": w(["rear_delts"], ["rotator_cuff", "mid_back", "lower_traps"]),
  "band-face-pull": w(["rear_delts"], ["rotator_cuff", "mid_back", "lower_traps"]),
  "prone-y-t-w-raise": w(["rear_delts", "lower_traps"], ["rotator_cuff", "mid_back"]),
  "copenhagen-plank": w(["adductors"], ["obliques"]),
  "bottoms-up-kettlebell-carry": w(["rotator_cuff", "obliques"], ["forearms"]),
};

/** Library tags, for exercises without a sub-pattern (field drills, warm-ups, older content). */
const BY_TAG: Record<string, Muscle[]> = {
  Chest: ["chest"], Back: ["mid_back"], Rhomboids: ["mid_back"], Lats: ["lats"], Traps: ["upper_traps"], "Lower Traps": ["lower_traps"], "Scapular Stabilizers": ["lower_traps"], "Serratus Anterior": ["serratus"],
  Shoulders: ["front_delts"], "Rear Delts": ["rear_delts"], "Posterior Shoulder": ["rear_delts"], "Rotator Cuff": ["rotator_cuff"],
  Biceps: ["biceps"], Triceps: ["triceps"], Forearms: ["forearms"], Grip: ["forearms"],
  Quads: ["quads"], Legs: ["quads", "hamstrings", "glutes"], "Patellar Tendon": ["quads"], Hamstrings: ["hamstrings"], Glutes: ["glutes"], "Glute Med": ["side_glutes"], Hips: ["side_glutes"],
  Adductors: ["adductors"], "Hip Flexors": ["hip_flexors"], Calves: ["calves"], Achilles: ["calves"], Ankles: ["calves"], "Tibialis Anterior": ["shins"],
  Core: ["abs"], Abs: ["abs"], Obliques: ["obliques"], Neck: ["neck"],
};

export interface MuscleSource { slug?: string | null; subPattern?: string | null; muscles?: string[] | null }

/** What one exercise trains. */
export function workOf(e: MuscleSource): Work {
  const known = (e.slug ? BY_SLUG[e.slug] : undefined) ?? (e.subPattern ? BY_SUB[e.subPattern] : undefined);
  if (known) return known;
  const tagged = (e.muscles ?? []).map((t) => BY_TAG[t] ?? []);
  const direct = tagged[0] ?? [];
  return { direct, helps: [...new Set(tagged.slice(1).flat())].filter((m) => !direct.includes(m)) };
}

// ------------------------------------------------------------------ what goes with what
/** The kind of day. A day only accepts exercises whose main muscle is on its list, so a press can't land on a back day. */
export type DayKind = "push" | "pull" | "legs" | "upper" | "arms" | "full";
const PUSH: Muscle[] = ["chest", "front_delts", "side_delts", "triceps", "serratus"];
const PULL: Muscle[] = ["lats", "mid_back", "rear_delts", "biceps", "forearms", "upper_traps", "lower_traps", "rotator_cuff", "neck"];
const LEGS: Muscle[] = ["quads", "hamstrings", "glutes", "side_glutes", "adductors", "calves", "shins", "hip_flexors", "lower_back"];
const CORE = new Set<Muscle>(["abs", "obliques"]);
const DAY_MUSCLES: Record<DayKind, ReadonlySet<Muscle>> = {
  push: new Set(PUSH),
  pull: new Set(PULL),
  legs: new Set(LEGS),
  upper: new Set([...PUSH, ...PULL]),
  arms: new Set<Muscle>(["front_delts", "side_delts", "rear_delts", "biceps", "triceps", "forearms", "rotator_cuff", "upper_traps", "lower_traps", "neck", "serratus"]),
  full: new Set(MUSCLES),
};
const isCore = (e: MuscleSource) => (e.subPattern?.startsWith("core") && e.slug !== "copenhagen-plank") || CORE.has(workOf(e).direct[0]);
/** Does this exercise belong on that day? Core work goes with any day. */
export function belongsOn(kind: DayKind, e: MuscleSource): boolean {
  const work = workOf(e);
  const lead = work.direct[0] ?? work.helps[0];
  return isCore(e) || (!!lead && DAY_MUSCLES[kind].has(lead));
}

const CATEGORY: Record<Muscle, string> = {
  chest: "Chest", lats: "Back", mid_back: "Back", quads: "Quads", hamstrings: "Hamstrings", glutes: "Glutes", abs: "Core",
  front_delts: "Shoulders", side_delts: "Shoulders", rear_delts: "Rear shoulders", rotator_cuff: "Rotator cuff",
  biceps: "Biceps", triceps: "Triceps", forearms: "Forearms", obliques: "Core", lower_back: "Lower back",
  side_glutes: "Side glutes", adductors: "Inner thighs", calves: "Calves", upper_traps: "Traps", lower_traps: "Traps",
  serratus: "Serratus", hip_flexors: "Hip flexors", shins: "Shins", neck: "Neck",
};
const TIER_CATEGORY: Record<string, string> = {
  primer: "Power", plyo: "Jumps", speed: "Speed", agility: "Agility", skill: "Position skill", conditioning: "Conditioning", recovery: "Mobility", warmup: "Mobility",
};
/** The one word next to an exercise: "Barbell Row, Back". */
export function categoryOf(e: MuscleSource & { tier?: string | null }): string {
  const byTier = e.tier ? TIER_CATEGORY[e.tier] : undefined;
  if (byTier) return byTier;
  if (isCore(e)) return "Core";
  const work = workOf(e);
  const lead = work.direct[0] ?? work.helps[0];
  return lead ? CATEGORY[lead] : "Mobility";
}

/** Small-muscle exercises that older blocks stored with the warm-up. */
const ARMOR_SUBS = new Set(["single_leg_shin", "neck_iso", "shoulder_cuff", "shoulder_scap", "scap_lower", "hip_flexor"]);
export const isArmor = (e: { subPattern?: string | null }): boolean => !!e.subPattern && ARMOR_SUBS.has(e.subPattern);
/** Does this row count as training? Warm-up drills of older blocks don't. */
export const countsAsWork = (block: string, e: { subPattern?: string | null }): boolean => block !== "warmup" || isArmor(e);

/**
 * Everything a session trains, for the line under its title. `trains` has a dedicated exercise in the session;
 * `helps` only assists. Both follow the fixed order of TARGETS so two days are easy to compare.
 */
export function sessionMuscles(rows: (MuscleSource & { block: string })[]): { trains: string[]; helps: string[] } {
  const direct = new Set<Muscle>();
  const helps = new Set<Muscle>();
  for (const r of rows) {
    if (!countsAsWork(r.block, r)) continue;
    const work = workOf(r);
    // a power primer is a few fast reps: it wakes the muscle up, it doesn't train it
    if (r.block === "primer") { [...work.direct, ...work.helps].forEach((m) => helps.add(m)); continue; }
    work.direct.forEach((m) => direct.add(m));
    work.helps.forEach((m) => helps.add(m));
  }
  return {
    trains: MUSCLES.filter((m) => direct.has(m)).map((m) => TARGETS[m].label),
    helps: MUSCLES.filter((m) => helps.has(m) && !direct.has(m)).map((m) => TARGETS[m].label),
  };
}

/** What a position needs more of than the weekly minimum. */
const POSITION_PRIORITY: Record<string, Muscle[]> = {
  quarterback: ["rotator_cuff", "lower_traps"],
  pitcher: ["rotator_cuff", "lower_traps"],
  infielder: ["rotator_cuff", "side_glutes"],
  outfielder: ["rotator_cuff", "hamstrings"],
  "offensive-lineman": ["neck", "upper_traps"],
  linebacker: ["neck", "upper_traps"],
  "wide-receiver": ["hamstrings", "calves"],
  "point-guard": ["calves", "side_glutes"],
  "shooting-guard": ["calves", "side_glutes"],
  center: ["calves", "side_glutes"],
  forward: ["adductors", "hamstrings"],
  midfielder: ["adductors", "calves"],
  defender: ["adductors", "neck"],
  goalkeeper: ["adductors", "rotator_cuff"],
};
export const priorityMuscles = (slug: string | undefined): Muscle[] => POSITION_PRIORITY[slug ?? ""] ?? [];

/** Throwers press at an angle (landmine) instead of heavy overhead. */
export const isThrower = (slug: string | undefined): boolean => ["quarterback", "pitcher", "infielder", "outfielder"].includes(slug ?? "");

