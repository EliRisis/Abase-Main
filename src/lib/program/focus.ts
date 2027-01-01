// What a day trains, worked out from the exercises in it (never hardcoded): muscle groups in the
// weight room, qualities on the field. The same groups drive the volume balance of a gym cycle.
import type { Attribute } from "./attributes";

export const MUSCLE_GROUPS = ["Back", "Chest", "Shoulders", "Arms", "Quads", "Hamstrings", "Glutes", "Core"] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

const GROUP_OF: Record<string, MuscleGroup> = {
  Chest: "Chest",
  Back: "Back", Lats: "Back", Rhomboids: "Back", Traps: "Back", "Lower Traps": "Back", "Scapular Stabilizers": "Back",
  Shoulders: "Shoulders", "Rear Delts": "Shoulders", "Rotator Cuff": "Shoulders", "Posterior Shoulder": "Shoulders", "Serratus Anterior": "Shoulders",
  Biceps: "Arms", Triceps: "Arms", Forearms: "Arms", Grip: "Arms",
  Quads: "Quads", Legs: "Quads", "Patellar Tendon": "Quads",
  Hamstrings: "Hamstrings",
  Glutes: "Glutes", "Glute Med": "Glutes",
  Core: "Core", Obliques: "Core", "Hip Flexors": "Core",
  // legs below and beside the big three: the calf, shin and inner thigh work counts toward the leg groups
  Calves: "Quads", Achilles: "Quads", Ankles: "Quads", "Tibialis Anterior": "Quads", Adductors: "Quads",
  Hips: "Glutes",
  Neck: "Back", "T-Spine": "Back",
};

export const QUALITY_LABEL: Record<Attribute, string> = {
  speed: "Linear Speed",
  agility: "Change of Direction",
  power: "Power",
  coordination: "Coordination",
  conditioning: "Conditioning",
  mobility: "Mobility",
  strength: "Strength",
};

/** The major groups an exercise works: the first one listed counts fully, the rest half. */
export function groupWeights(muscles: string[]): Partial<Record<MuscleGroup, number>> {
  const out: Partial<Record<MuscleGroup, number>> = {};
  muscles.forEach((m, i) => {
    const g = GROUP_OF[m];
    if (g) out[g] = Math.max(out[g] ?? 0, i === 0 ? 1 : 0.5);
  });
  return out;
}

/** Every major group an exercise touches, main one first. */
export function directGroups(muscles: string[]): MuscleGroup[] {
  const out: MuscleGroup[] = [];
  for (const m of muscles) { const g = GROUP_OF[m]; if (g && !out.includes(g)) out.push(g); }
  return out;
}

export function primaryGroup(muscles: string[]): MuscleGroup | null {
  for (const m of muscles) if (GROUP_OF[m]) return GROUP_OF[m];
  return null;
}

export function groupVolume(items: { muscles: string[]; sets: number }[]): Record<MuscleGroup, number> {
  const out = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>;
  for (const it of items) {
    const w = groupWeights(it.muscles);
    for (const g of MUSCLE_GROUPS) out[g] += (w[g] ?? 0) * it.sets;
  }
  return out;
}

const topTwo = <K extends string>(scores: [K, number][]) => scores.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 2);

/** Naming a day: each lift counts mostly for what it is meant for, and the big lifts lead over the small ones. */
const TITLE_WEIGHT: Record<string, number> = { primer: 0, main: 1.5, secondary: 1, accessory: 0.5, core: 0.25 };
function titleVolume(items: { muscles: string[]; block: string; sets: number }[]): Record<MuscleGroup, number> {
  const out = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>;
  for (const it of items) {
    const first = primaryGroup(it.muscles);
    for (const g of directGroups(it.muscles)) out[g] += it.sets * (g === first ? 1 : 0.25) * (TITLE_WEIGHT[it.block] ?? 0.5);
  }
  return out;
}

/** "Back and Chest" for the weight room, "Linear Speed and Mobility" on the field. Warm-ups don't count. */
export function focusLabel(track: "weight_room" | "field", items: { muscles: string[]; role: Attribute; block: string; sets: number }[]): string {
  const work = items.filter((i) => i.block !== "warmup");
  const list = work.length ? work : items;
  if (track === "weight_room") {
    const volume = titleVolume(list);
    const total = MUSCLE_GROUPS.reduce((s, g) => s + volume[g], 0);
    const top = topTwo(MUSCLE_GROUPS.map((g) => [g, volume[g]] as [MuscleGroup, number]));
    if (top.length === 0) return "Mobility";
    if (total > 0 && top.reduce((s, [, v]) => s + v, 0) / total < 0.34) return "Full Body";
    return top.map(([g]) => g).join(" and ");
  }
  const sets = new Map<Attribute, number>();
  for (const i of list) sets.set(i.role, (sets.get(i.role) ?? 0) + i.sets);
  const top = topTwo([...sets.entries()]);
  return top.length ? top.map(([a]) => QUALITY_LABEL[a]).join(" and ") : "Field Work";
}
