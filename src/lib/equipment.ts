// What an athlete can check off, and what an exercise can require.
// A requirement is a key ("sled") or a choice ("cable|bands"); an exercise needs every requirement met.

export const EQUIPMENT_GROUPS = [
  {
    label: "Free weights",
    items: [
      { key: "barbell", label: "Barbell & plates" },
      { key: "dumbbells", label: "Dumbbells" },
      { key: "kettlebells", label: "Kettlebells" },
      { key: "trap_bar", label: "Trap bar" },
      { key: "landmine", label: "Landmine" },
      { key: "med_ball", label: "Medicine ball" },
    ],
  },
  {
    label: "Racks and machines",
    items: [
      { key: "rack", label: "Squat rack" },
      { key: "bench", label: "Bench" },
      { key: "pull_up_bar", label: "Pull-up bar" },
      { key: "dip_bars", label: "Dip bars" },
      { key: "cable", label: "Cable machine" },
      { key: "machines", label: "Weight machines" },
      { key: "cardio", label: "Air bike or rower" },
    ],
  },
  {
    label: "Gym extras",
    items: [
      { key: "bands", label: "Resistance bands" },
      { key: "plyo_box", label: "Plyo boxes" },
      { key: "sled", label: "Sled" },
      { key: "battle_ropes", label: "Battle ropes" },
      { key: "ab_wheel", label: "Ab wheel" },
      { key: "sliders", label: "Sliders" },
      { key: "jump_rope", label: "Jump rope" },
    ],
  },
  {
    label: "Field",
    items: [
      { key: "cones_ladder", label: "Agility ladder & cones" },
      { key: "hurdles", label: "Mini hurdles" },
      { key: "balls", label: "Tennis, reaction or game ball" },
    ],
  },
] as const;

export type EquipmentKey = (typeof EQUIPMENT_GROUPS)[number]["items"][number]["key"];
export const EQUIPMENT_KEYS: EquipmentKey[] = EQUIPMENT_GROUPS.flatMap((g) => g.items.map((i) => i.key as EquipmentKey));

/** Most commercial gyms have these, so they start checked. */
export const DEFAULT_EQUIPMENT: EquipmentKey[] = ["barbell", "dumbbells", "rack", "bench"];

export function canDo(requires: readonly string[], have: ReadonlySet<string>): boolean {
  return requires.every((r) => r.split("|").some((k) => have.has(k)));
}

/** "sled, cable|bands" -> ["sled", "cable|bands"], or null if any word is not a known key. */
export function parseRequirements(raw: string): string[] | null {
  const list = raw.split(",").map((s) => s.trim()).filter(Boolean);
  const known = new Set<string>(EQUIPMENT_KEYS);
  return list.every((r) => r.split("|").every((k) => known.has(k))) ? list : null;
}

/** Gear that adds weight even when the exercise isn't a classic lift (carries, throws, sled work). */
const WEIGHTED = new Set<string>(["dumbbells", "kettlebells", "med_ball", "sled", "cable"]);

export type LoadKind = "weight" | "band" | "bodyweight";

/** What makes an exercise hard: a weight the athlete picks, a band, or their own body. null = load doesn't apply (cardio). */
export function loadKind(mode: string | null | undefined, requires: readonly string[] | null | undefined): LoadKind | null {
  if (!mode || mode === "steady" || mode === "interval") return null;
  if (mode === "loaded") return "weight";
  const gear = (requires ?? []).flatMap((r) => r.split("|"));
  if (gear.some((g) => WEIGHTED.has(g))) return "weight";
  return gear.includes("bands") ? "band" : "bodyweight";
}
