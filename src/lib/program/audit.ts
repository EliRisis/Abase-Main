// Audit harness: builds programs across the whole matrix and checks them like a strength coach would.
// Pure (no I/O). `scripts/audit-programs.mjs` prints samples and runs it; `audit.test.ts` runs it in `npm test`.
// Each generator step adds its own check group; a group is switched on in ACTIVE_GROUPS once that step is done.
import { EQUIPMENT_KEYS } from "../equipment";
import { assembleProgram, eligiblePool, type AssembleInput, type AssembleResult, type AssembledDay, type ExerciseInput, type Violation } from "./assembler";
import { directGroups, groupWeights, MUSCLE_GROUPS, type MuscleGroup } from "./focus";

export type AuditGroup = "anatomy" | "coverage" | "warmup" | "core" | "court" | "field";
/** The plan says about 2.5x; pulling at least as much as pushing puts Back well above Chest, so the audit allows a little more. */
export const MAX_GROUP_RATIO = 3;
/** Pull sets should match push sets; beginners without a pull-up bar or cable get a small allowance. */
export const MIN_PULL_SHARE = 0.8;
export const ALL_GROUPS: AuditGroup[] = ["anatomy", "coverage", "warmup", "core", "court", "field"];
/** Raise as steps land. */
export const ACTIVE_GROUPS: AuditGroup[] = ["anatomy", "coverage", "warmup", "core", "court"];

// ------------------------------------------------------------------ the fixture
export interface FixtureContent {
  positions: { id: string; name: string; slug: string; sport: string; surface: "court" | "field"; rotational: boolean; base: AssembleInput["base"] }[];
  phases: Record<string, { config: AssembleInput["config"]; modifiers: AssembleInput["phaseModifiers"] }>;
  exercises: ExerciseInput[];
}

export const EQUIPMENT_PROFILES: Record<string, readonly string[] | null> = {
  full: null,
  "dumbbells+bench": ["dumbbells", "bench"],
  "bodyweight+bands": ["bands"],
};

export interface MatrixCase {
  label: string;
  input: AssembleInput;
  gym: number;
  field: number;
  positionName: string;
  phase: string;
  level: string;
  equipment: string;
}

export function makeInput(
  content: FixtureContent,
  o: { position: string; phase: string; level: "beginner" | "intermediate" | "advanced"; equipment?: string; gym: number; field: number; weeks?: number; sessionMinutes?: number | null; emphasis?: AssembleInput["emphasis"] },
): AssembleInput {
  const pos = content.positions.find((p) => p.name === o.position || p.slug === o.position)!;
  const ph = content.phases[o.phase];
  return {
    positionId: pos.id,
    positionSlug: pos.slug,
    sportSlug: pos.sport,
    surface: pos.surface,
    rotational: pos.rotational,
    phase: o.phase as AssembleInput["phase"],
    level: o.level,
    base: pos.base,
    phaseModifiers: ph.modifiers,
    emphasis: o.emphasis ?? [],
    plateau: [],
    config: ph.config,
    exercises: content.exercises,
    limitations: [],
    events: [],
    notes: {},
    startDate: "2026-01-05",
    target: null,
    weeks: o.weeks,
    days: { weight_room: o.gym, field: o.field },
    equipment: EQUIPMENT_PROFILES[o.equipment ?? "full"],
    sessionMinutes: o.sessionMinutes ?? null,
  };
}

/** Every position x phase x level x equipment profile; gym and field day counts are rotated so all 25 pairs are covered (the app allows 2 to 6 days per track). */
export function matrix(content: FixtureContent, weeks = 4): MatrixCase[] {
  const out: MatrixCase[] = [];
  const pairs: [number, number][] = [];
  for (let g = 2; g <= 6; g++) for (let f = 2; f <= 6; f++) pairs.push([g, f]);
  let i = 0;
  for (const p of content.positions)
    for (const phase of Object.keys(content.phases))
      for (const level of ["beginner", "intermediate", "advanced"] as const)
        for (const equipment of Object.keys(EQUIPMENT_PROFILES)) {
          const [gym, field] = pairs[(i * 7) % pairs.length];
          i++;
          out.push({
            label: `${p.name} | ${phase} | ${level} | ${equipment} | ${gym}g/${field}f`,
            input: makeInput(content, { position: p.name, phase, level, equipment, gym, field, weeks }),
            gym,
            field,
            positionName: p.name,
            phase,
            level,
            equipment,
          });
        }
  return out;
}

// ------------------------------------------------------------------ helpers
const BLOCK_ORDER = ["warmup", "primer", "main", "secondary", "accessory", "core", "finisher"];
const has = (e: ExerciseInput, key: string) => (e.tier ?? "") === key;

/** The role an exercise plays; untagged content falls back to a guess so the harness can describe the old generator too. */
export function tierOf(e: ExerciseInput): string {
  if (e.tier) return e.tier;
  if (e.pattern === "mobility") return "warmup";
  if (e.pattern === "core") return "core";
  if (e.pattern === "plyometric") return "plyo";
  if (e.pattern === "locomotion") return "speed";
  if (e.mode === "loaded" && e.attrs.strength >= 7 && ["squat", "hinge", "upper_push", "upper_pull"].includes(e.pattern ?? "")) return "main";
  return "accessory";
}

const byId = (input: AssembleInput) => new Map(input.exercises.map((e) => [e.id, e]));
const ex = (m: Map<string, ExerciseInput>, id: string) => m.get(id)!;
const isLow = (d: AssembledDay) => d.intensity === "low";
const gymDays = (r: AssembleResult, w: number) => r.days.filter((d) => d.weekNumber === w && d.setting === "weight_room");
const fieldDays = (r: AssembleResult, w: number) => r.days.filter((d) => d.weekNumber === w && d.setting === "field");
const weeksOf = (r: AssembleResult) => [...new Set(r.days.map((d) => d.weekNumber))].sort((a, b) => a - b);
const count = (d: AssembledDay, block: string) => d.exercises.filter((x) => x.block === block).length;
const working = (d: AssembledDay) => d.exercises.filter((x) => x.block !== "warmup");

export const COURT_BANNED_NAMES = /(40-yard|60-yard|flying 30|200-meter|cross-field|300-yard|fartlek|zone 2|hill sprint|resisted sled|wicket|gasser|tempo strides|build-up sprint)/i;
export const LADDER_OR_FOOTWORK_WARMUP_ONLY = /(agility ladder|ladder in-out|ladder lateral|icky shuffle|carioca|a-skip|b-skip|c-skip|ankling)/i;

// -------------------------------------------------------------------- checks
export function auditProgram(result: AssembleResult, input: AssembleInput, groups: AuditGroup[] = ACTIVE_GROUPS): Violation[] {
  const v: Violation[] = [];
  const add = (rule: string, detail: string) => v.push({ rule, detail });
  const exs = byId(input);
  const on = (g: AuditGroup) => groups.includes(g);
  const weeks = weeksOf(result);
  const timed = !!input.sessionMinutes;
  const phase = input.phase;
  const where = (d: AssembledDay) => `cycle ${d.weekNumber} ${d.setting === "field" ? (input.surface === "court" ? "court" : "field") : "gym"} day ${d.dayNumber}`;

  // ---------------------------------------------------------------- 1. anatomy (gym)
  if (on("anatomy")) {
    for (const d of result.days.filter((x) => x.setting === "weight_room" && !isLow(x))) {
      const w = working(d);
      const fullBody = d.template === "full_strength";
      const power = d.template === "gym_power";
      const n = (b: string) => count(d, b);
      if (!timed && (w.length < (phase === "in_season" ? 5 : 6) || w.length > 9)) add("gym.working-count", `${where(d)}: ${w.length} working exercises`);
      if (!timed) {
        if (n("main") !== (fullBody ? 2 : 1)) add("gym.main-count", `${where(d)}: ${n("main")} main lifts (${d.template})`);
        if (n("primer") > (power ? 2 : 1)) add("gym.primer-count", `${where(d)}: ${n("primer")} primers`);
        if (n("secondary") < (phase === "in_season" ? 1 : 2) || n("secondary") > 2) add("gym.secondary-count", `${where(d)}: ${n("secondary")} secondary`);
        if (n("accessory") > 3 || n("accessory") < (phase === "in_season" ? 1 : 2)) add("gym.accessory-count", `${where(d)}: ${n("accessory")} accessory`);
        if (n("core") < 1 || n("core") > 2) add("gym.core-count", `${where(d)}: ${n("core")} core`);
        if (n("finisher") > 1) add("gym.finisher-count", `${where(d)}: ${n("finisher")} finishers`);
      }
      let last = -1;
      for (const x of d.exercises) {
        const o = BLOCK_ORDER.indexOf(x.block);
        if (o < last) add("gym.block-order", `${where(d)}: ${x.name} (${x.block}) is out of order`);
        last = Math.max(last, o);
        const e = ex(exs, x.exerciseId);
        if (x.block === "main" && !has(e, "main") && !(!e.tier && tierOf(e) === "main")) add("gym.main-eligible", `${where(d)}: ${x.name} is not a main-lift exercise`);
        const limits: Record<string, [number, number]> = { main: [2, 5], primer: [2, 5], secondary: [2, 4], accessory: [2, 3], core: [2, 3], finisher: [1, 4] };
        const lim = limits[x.block];
        if (lim && (x.sets < lim[0] || x.sets > lim[1])) add("gym.sets-range", `${where(d)}: ${x.name} ${x.block} ${x.sets} sets`);
      }
      const seen = new Map<string, string>();
      for (const x of w) {
        const sp = ex(exs, x.exerciseId).subPattern;
        if (!sp) continue;
        if (seen.has(sp)) add("gym.duplicate-subpattern", `${where(d)}: ${x.name} and ${seen.get(sp)} are both ${sp}`);
        seen.set(sp, x.name);
      }
      if (timed && d.estMinutes > input.sessionMinutes! + 10) add("gym.session-length", `${where(d)}: ~${d.estMinutes} min over ${input.sessionMinutes}`);
    }
  }

  // ---------------------------------------------------------------- 2. muscle coverage per gym cycle
  if (on("coverage")) {
    for (const w of weeks) {
      const days = gymDays(result, w).filter((d) => !isLow(d));
      if (days.length === 0) continue;
      const n = days.length;
      const deload = days.some((d) => d.deload);
      const exposure = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>;
      const planes = new Map<string, number>();
      const sets = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>;
      for (const d of days) {
        const seenToday = new Set<MuscleGroup>();
        for (const x of working(d)) {
          const e = ex(exs, x.exerciseId);
          for (const g of directGroups(e.muscles)) seenToday.add(g);
          for (const [g, w] of Object.entries(groupWeights(e.muscles))) sets[g as MuscleGroup] += w * x.sets;
          const plane = planeOf(e);
          if (plane) planes.set(plane, (planes.get(plane) ?? 0) + 1);
        }
        for (const g of seenToday) exposure[g]++;
      }
      const need = n >= 3 ? 2 : 1;
      for (const g of MUSCLE_GROUPS) if (exposure[g] < need) add("coverage.group", `cycle ${w} (${n} gym days): ${g} trained ${exposure[g]}x, needs ${need}`);
      const doable = new Set(eligiblePool(input).filter((e) => e.setting !== "field" && (e.tier === "main" || e.tier === "secondary" || e.tier === "accessory")).map((e) => planeOf(e)));
      const required = ["squat", "hinge", "single_leg", "h_push", "v_push", "h_pull", "v_pull", "core"].filter((p) => doable.has(p));
      const wantEach = 1;
      if (n >= 2) for (const p of required) if ((planes.get(p) ?? 0) < wantEach) add("coverage.pattern", `cycle ${w} (${n} gym days): ${p} appears ${planes.get(p) ?? 0}x, needs ${wantEach}`);
      const major: MuscleGroup[] = ["Back", "Chest", "Shoulders", "Quads", "Hamstrings", "Glutes"];
      const vals = major.map((g) => sets[g]);
      if (!deload && n >= 3 && Math.min(...vals) > 0 && Math.max(...vals) / Math.min(...vals) > MAX_GROUP_RATIO) add("coverage.balance", `cycle ${w}: ${major.map((g) => `${g} ${sets[g]}`).join(", ")}`);
      let pull = 0, push = 0;
      for (const d of days) for (const x of working(d).filter((y) => y.block !== "primer")) {
        const sp = ex(exs, x.exerciseId).subPattern ?? "";
        if (/^(h_pull|v_pull|arms_biceps)/.test(sp)) pull += x.sets;
        if (/^(h_push|v_push|arms_triceps)/.test(sp)) push += x.sets;
      }
      if (!deload && pull < push * MIN_PULL_SHARE) add("coverage.pull-push", `cycle ${w}: ${pull} pull sets vs ${push} push sets`);
      if (n <= 4 && n >= 2) {
        const ordered = [...days].sort((a, b) => a.date.localeCompare(b.date));
        for (let i = 1; i < ordered.length; i++) {
          const gap = Math.round((Date.parse(ordered[i].date) - Date.parse(ordered[i - 1].date)) / 86_400_000);
          if (gap !== 1 || ordered[i].template === "gym_power" || ordered[i - 1].template === "gym_power") continue;
          const hard = (d: AssembledDay) => new Set(d.exercises.filter((x) => x.block === "main" || x.block === "secondary").flatMap((x) => directGroups(ex(exs, x.exerciseId).muscles).slice(0, 1)));
          const a = hard(ordered[i - 1]);
          const shared = [...hard(ordered[i])].filter((g) => a.has(g));
          if (shared.length) add("coverage.consecutive", `cycle ${w}: ${shared.join(", ")} hard on day ${ordered[i - 1].dayNumber} and ${ordered[i].dayNumber}`);
        }
      }
    }
    for (const e of input.exercises) if (e.setting !== "field" && e.tier !== "warmup" && e.tier !== "recovery" && directGroups(e.muscles).length === 0 && e.mode !== "mobility") add("coverage.unmapped", `${e.name} maps to no muscle group (${e.muscles.join(", ")})`);
  }

  // ---------------------------------------------------------------- 3. warm-ups
  if (on("warmup")) {
    for (const d of result.days.filter((x) => !isLow(x))) {
      const items = d.exercises.filter((x) => x.block === "warmup");
      const roles = items.map((x) => ex(exs, x.exerciseId).warmupRole ?? "");
      const kind = (r: string) => r.split("_")[0];
      const order = ["raise", "dynamic", "mobilize", "footwork", "activate", "potentiate", "strides"];
      const parts = new Set(roles.map(kind));
      if (d.setting === "weight_room") {
        for (const need of ["raise", "mobilize", "activate", "potentiate"]) if (!parts.has(need)) add("warmup.part", `${where(d)}: no ${need} item`);
        if (items.length < 5 || items.length > 7) add("warmup.count", `${where(d)}: ${items.length} warm-up items`);
      } else {
        for (const need of ["raise", "dynamic", "footwork", "strides"]) if (!parts.has(need)) add("warmup.part", `${where(d)}: no ${need} item`);
        if (items.length < 6 || items.length > 10) add("warmup.count", `${where(d)}: ${items.length} warm-up items`);
      }
      let last = -1;
      for (const r of roles) {
        const o = order.indexOf(kind(r));
        if (o >= 0 && o < last) add("warmup.order", `${where(d)}: ${r} out of order`);
        last = Math.max(last, o);
      }
      for (const x of items) {
        const e = ex(exs, x.exerciseId);
        if (e.pattern === "core" || e.mode === "hold" || (e.tier && e.tier !== "warmup")) add("warmup.item", `${where(d)}: ${x.name} is not a warm-up exercise`);
        if (e.tier === undefined || e.tier === null) {
          if (e.pattern === "core" || e.mode === "hold") continue;
        }
      }
    }
    for (const d of result.days) for (const x of d.exercises) if (x.block !== "warmup" && LADDER_OR_FOOTWORK_WARMUP_ONLY.test(x.name)) add("warmup.misplaced", `${where(d)}: ${x.name} outside the warm-up`);
  }

  // ---------------------------------------------------------------- 4. core
  if (on("core")) {
    for (const w of weeks) {
      const days = gymDays(result, w).filter((d) => !isLow(d));
      const cats = new Set<string>();
      for (const d of days) {
        const core = working(d).filter((x) => tierOf(ex(exs, x.exerciseId)) === "core");
        if (!timed && (core.length < 1 || core.length > 2)) add("core.count", `${where(d)}: ${core.length} core exercises`);
        const here = core.map((x) => ex(exs, x.exerciseId).coreCategory ?? "?");
        if (new Set(here).size !== here.length) add("core.variety", `${where(d)}: core categories repeat (${here.join(", ")})`);
        for (const c of here) cats.add(c);
        for (const x of d.exercises.filter((y) => y.block === "warmup")) if (ex(exs, x.exerciseId).pattern === "core") add("core.in-warmup", `${where(d)}: ${x.name} in the warm-up`);
        for (const x of d.exercises) if ((x.block as string) === "core" && tierOf(ex(exs, x.exerciseId)) !== "core") add("core.block", `${where(d)}: ${x.name} is in the core block but not a core exercise`);
      }
      const need = days.length <= 1 ? 2 : 3;
      if (days.length && !timed && cats.size < need) add("core.categories", `cycle ${w}: ${cats.size} core categories, needs ${need}`);
      if (input.rotational && days.length && !timed && ![...days].some((d) => d.exercises.some((x) => ex(exs, x.exerciseId).coreCategory === "rotational_power"))) add("core.rotational", `cycle ${w}: no rotational power work for a rotational position`);
    }
    for (const d of result.days.filter((x) => x.setting === "field" && !isLow(x))) {
      const core = working(d).filter((x) => tierOf(ex(exs, x.exerciseId)) === "core" || ex(exs, x.exerciseId).pattern === "core");
      if (core.length > 1) add("core.field-count", `${where(d)}: ${core.length} core items on a field day`);
    }
  }

  // ---------------------------------------------------------------- 5. court vs field
  if (on("court")) {
    if (input.surface === "court") {
      for (const d of result.days) for (const x of d.exercises) {
        const e = ex(exs, x.exerciseId);
        const surfaces = e.surfaces ?? ["court", "field"];
        if (!surfaces.includes("court") || (COURT_BANNED_NAMES.test(e.name) && !/^(court|half-court|full-court)/i.test(e.name))) add("court.incompatible", `${where(d)}: ${x.name} does not fit a court`);
      }
    }
  }

  // ---------------------------------------------------------------- 6. field / court sessions
  if (on("field")) {
    for (const w of weeks) {
      const days = fieldDays(result, w);
      const qualities = new Set<string>();
      for (const d of days) {
        const rec = d.template === "recovery" || d.template === "aerobic";
        const work = working(d);
        const tiers = work.map((x) => tierOf(ex(exs, x.exerciseId)));
        for (const t of tiers) qualities.add(t);
        if (rec) continue;
        const mob = work.filter((x) => ex(exs, x.exerciseId).pattern === "mobility" || ex(exs, x.exerciseId).mode === "mobility");
        if (mob.length > 0) add("field.mobility-in-training", `${where(d)}: ${mob.length} mobility items in a training session`);
        const cond = tiers.filter((t) => t === "conditioning").length;
        if (cond > 1) add("field.conditioning-stack", `${where(d)}: ${cond} conditioning items`);
        const nSpeedAgility = tiers.filter((t) => t === "speed" || t === "agility").length;
        const nPlyo = tiers.filter((t) => t === "plyo").length;
        if (!timed && !isLow(d) && d.template !== "conditioning") {
          if (nSpeedAgility < 1 || nSpeedAgility > 3) add("field.speed-count", `${where(d)}: ${nSpeedAgility} speed/agility drills`);
          if (nPlyo < 1 || nPlyo > 3) add("field.plyo-count", `${where(d)}: ${nPlyo} plyometrics`);
        }
        const contacts = work.reduce((s, x) => s + (tierOf(ex(exs, x.exerciseId)) === "plyo" ? contactsOf(x.sets, x.reps, ex(exs, x.exerciseId).contactsPerRep ?? 1) : 0), 0);
        const cap = input.level === "beginner" ? 140 : input.level === "advanced" ? 160 : 150;
        if (contacts > cap) add("field.contacts", `${where(d)}: ${contacts} ground contacts`);
        if (!timed && tiers.filter((t) => t === "skill").length < 1) add("field.position-skill", `${where(d)}: no position-specific drill`);
      }
      if (days.length >= 3 && !days.every((d) => d.template === "recovery")) {
        for (const q of ["speed", "agility", "plyo", "skill", "conditioning"]) if (!qualities.has(q)) add("field.quality", `cycle ${w}: no ${q} work`);
      }
    }
  }
  return v;
}

/** Movement plane of a gym exercise, from its sub-pattern (falls back to the coarse pattern). */
export function planeOf(e: ExerciseInput): string | null {
  const sp = e.subPattern ?? "";
  const known = ["squat", "hinge", "single_leg", "h_push", "v_push", "h_pull", "v_pull"];
  for (const k of known) if (sp.startsWith(k)) return k;
  if (e.pattern === "core") return "core";
  if (!sp) {
    if (e.pattern === "squat" || e.pattern === "hinge" || e.pattern === "single_leg") return e.pattern;
    if (e.pattern === "upper_push") return "h_push";
    if (e.pattern === "upper_pull") return "h_pull";
  }
  return null;
}

/** "3 x 5 = 15 contacts": total ground contacts of a plyometric prescription. */
export function contactsOf(sets: number, reps: string, perRep: number): number {
  const m = /(\d+)/.exec(reps);
  return sets * (m ? Number(m[1]) : 1) * perRep;
}

// ------------------------------------------------------------------ running it
export interface MatrixReport {
  programs: number;
  violations: { label: string; rule: string; detail: string }[];
  byRule: Record<string, number>;
}

export function runMatrix(content: FixtureContent, groups: AuditGroup[], weeks = 4, cases = matrix(content, weeks)): MatrixReport {
  const violations: MatrixReport["violations"] = [];
  const byRule: Record<string, number> = {};
  for (const c of cases) {
    const result = assembleProgram(c.input);
    for (const x of auditProgram(result, c.input, groups)) {
      violations.push({ label: c.label, ...x });
      byRule[x.rule] = (byRule[x.rule] ?? 0) + 1;
    }
  }
  return { programs: cases.length, violations, byRule };
}

// ------------------------------------------------------------------ printing
const rest = (s: number | null) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "-");

/** One program's first cycle, written like a coach's sheet. */
export function formatCycle(result: AssembleResult, input: AssembleInput, cycle = 1): string {
  const lines: string[] = [];
  for (const d of result.days.filter((x) => x.weekNumber === cycle)) {
    const track = d.setting === "field" ? (input.surface === "court" ? "COURT" : "FIELD") : "GYM";
    lines.push(`${track} DAY ${d.dayNumber}: ${d.title} [${d.template}, ${d.intensity}, ~${d.estMinutes} min]`);
    for (const x of d.exercises) lines.push(`  ${x.block.toUpperCase().padEnd(9)} ${x.name.padEnd(34)} ${String(x.sets)} x ${x.reps}`.padEnd(70) + ` rest ${rest(x.restSeconds)}${x.rxNote ? `  (${x.rxNote.slice(0, 60)})` : ""}`);
    lines.push("");
  }
  return lines.join("\n");
}

export function sampleCases(content: FixtureContent): { title: string; input: AssembleInput }[] {
  
  const out: { title: string; input: AssembleInput }[] = [];
  const add = (title: string, position: string, gym: number, field: number, equipment = "full", phase = "off_season", level: "beginner" | "intermediate" | "advanced" = "intermediate") =>
    out.push({ title, input: makeInput(content, { position, phase, level, equipment, gym, field, weeks: 4 }) });
  const named = (n: string) => content.positions.find((p) => p.name === n)!.name;
  add("Quarterback, 3 gym days, 3 field days", named("Quarterback"), 3, 3);
  add("Center (basketball), 3 gym days, 5 field days", named("Center"), 3, 5);
  add("Midfielder (soccer), 4 gym days, 3 field days", named("Midfielder"), 4, 3);
  add("Pitcher (baseball), 2 gym days, 3 field days", named("Pitcher"), 2, 3);
  add("Linebacker, 6 gym days, 5 field days", named("Linebacker"), 6, 5);
  add("Point Guard, dumbbells and bench only, 3 gym days, 3 field days", named("Point Guard"), 3, 3, "dumbbells+bench");
  return out;
}

export { EQUIPMENT_KEYS };
