// Refreshes src/lib/program/__fixtures__/content.json from the live public training content (read-only, anon key).
// Usage: node scripts/refresh-fixture.mjs
// The generator tests and the audit harness read this file, so run it again after any change to the exercise library.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(join(root, ".env.local"), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const get = async (path) => {
  const r = await fetch(`${url}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(`${path} ${r.status} ${await r.text()}`);
  return r.json();
};

const [ex, scope, positions, sports, needs, cfgs, mods, rolePx] = await Promise.all([
  get("exercises?select=*&order=name"),
  get("exercise_positions?select=exercise_id,position_id"),
  get("positions?select=id,name,slug,sport_id&order=name"),
  get("sports?select=*"),
  get("position_needs_profiles?select=*"),
  get("training_phase_config?select=*"),
  get("phase_attribute_modifiers?select=phase,attribute,modifier"),
  get("exercise_role_prescriptions?select=exercise_id,role,sets,reps,load_pct,tempo"),
]);

const exercises = ex.map((r) => ({
  id: r.id,
  name: r.name,
  slug: r.slug,
  attrs: { speed: r.attr_speed, strength: r.attr_strength, power: r.attr_power, agility: r.attr_agility, coordination: r.attr_coordination, conditioning: r.attr_conditioning, mobility: r.attr_mobility },
  pattern: r.movement_pattern,
  mode: r.prescription_mode,
  loadedAreas: r.loaded_areas ?? [],
  positionScope: scope.filter((s) => s.exercise_id === r.id).map((s) => s.position_id),
  setting: r.setting === "recovery" ? "either" : r.setting,
  requires: r.required_equipment ?? [],
  minLevel: r.min_level,
  muscles: r.muscle_groups ?? [],
  rolePrescriptions: Object.fromEntries(rolePx.filter((p) => p.exercise_id === r.id).map((p) => [p.role, { sets: p.sets, reps: p.reps, loadPct: p.load_pct, tempo: p.tempo }])),
  tier: r.exercise_tier ?? null,
  subPattern: r.sub_pattern ?? null,
  coreCategory: r.core_category ?? null,
  surfaces: r.surfaces ?? ["court", "field"],
  contactsPerRep: r.contacts_per_rep ?? 1,
  warmupRole: r.warmup_role ?? null,
}));

const sportById = new Map(sports.map((s) => [s.id, s]));
const out = {
  positions: positions.map((p) => {
    const n = needs.find((x) => x.position_id === p.id);
    const sport = sportById.get(p.sport_id);
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      sport: sport.slug,
      surface: sport.surface ?? (sport.slug === "basketball" ? "court" : "field"),
      rotational: n.rotational,
      base: { speed: n.attr_speed, strength: n.attr_strength, power: n.attr_power, agility: n.attr_agility, coordination: n.attr_coordination, conditioning: n.attr_conditioning, mobility: n.attr_mobility },
    };
  }),
  phases: Object.fromEntries(
    cfgs.map((c) => [
      c.phase,
      {
        config: { sessionsPerWeek: c.sessions_per_week, volumePct: c.volume_pct, maxHighIntensity: c.max_high_intensity_sessions, maxSessionIntensity: c.max_session_intensity, deloadEvery: c.deload_every_weeks },
        modifiers: Object.fromEntries(mods.filter((m) => m.phase === c.phase).map((m) => [m.attribute, m.modifier])),
      },
    ]),
  ),
  exercises,
};
// keys the older tests read
out.position = out.positions[0];
out.phase = "off_season";
out.config = out.phases.off_season.config;

const path = join(root, "src/lib/program/__fixtures__/content.json");
mkdirSync(dirname(path), { recursive: true });
writeFileSync(path, JSON.stringify(out) + "\n");
console.log(`${exercises.length} exercises, ${out.positions.length} positions, phases: ${Object.keys(out.phases).join(", ")}`);
