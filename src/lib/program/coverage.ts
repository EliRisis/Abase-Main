// The self-check for a gym cycle. It asks what a coach would ask before handing the plan over (is every muscle trained,
// is it enough, is it balanced, does it fit the time) and repairs what fails: a set more, an exercise added, or a swap.
// Pure and deterministic. Runs on every cycle of every block, including lighter ones and short sessions.
import type { ExerciseInput } from "./assembler";
import { countsAsWork, isArmor, levelOf, MUSCLES, TARGETS, workOf, type Muscle, type MuscleLevel } from "./muscles";
import { minutesOf, type Block } from "./prescription";

export interface PlanRow { e: ExerciseInput; block: Block; sets: number; reps: string }
export interface PlanDay { rows: PlanRow[]; region: "lower" | "upper" | "full" }

/** Weekly sets per muscle by gym days (index 0 = 1 day). A direct set counts 1, an assisting one a half. */
const MINIMUM: Record<MuscleLevel, number[]> = {
  major: [3, 5, 7, 8, 8, 9],
  direct: [1, 2, 3, 3, 4, 4],
  support: [1, 1.5, 2, 2, 3, 3],
};
/** Priority muscles of a position get at least this many sets of their own. */
const PRIORITY_SETS = 4;
/** More sets than this for one muscle in one day add fatigue, not training. */
export const DAY_CAP = 11;
export const MAX_WORKING = 10;
export const MIN_WORKING = 6;
export const FULL_SESSION_MINUTES = 80;
/** Pressing always trains the front delts and hinging the lower back, so they don't need an exercise of their own. */
const COVERED_BY_COMPOUNDS = new Set<Muscle>(["front_delts", "lower_back"]);
/** Arms are never left to the big lifts, however few days there are. */
const ALWAYS_DIRECT = new Set<Muscle>(["biceps", "triceps"]);

export interface CoverageContext {
  /** Gym exercises this athlete can do (equipment, level, position, go-easy areas already applied). */
  pool: ExerciseInput[];
  /** 1 = a normal cycle; lighter phases and deloads scale the minimums down. */
  factor: number;
  priority: Muscle[];
  rotational: boolean;
  /** Throwers press at an angle; straight overhead work is not asked of them. */
  thrower: boolean;
  /** Minutes per session, when the athlete set a limit. */
  limit: number | null;
  /** Muscles the cycles before this one had no room for (short sessions), with how many in a row. The longer, the sooner they get a turn. */
  overdue?: ReadonlyMap<Muscle, number>;
  /** Exercises of days that are already locked in this cycle: they count, but can't change. */
  locked: ExerciseInput[][];
}
export interface Issue { rule: string; muscle?: Muscle; day?: number; plane?: string; detail: string; cost: number }

const working = (r: PlanRow) => r.block !== "warmup" && r.block !== "primer";
const PULL = /^(h_pull|v_pull)/;
const PUSH = /^(h_push|v_push)/;
const LOCKED_SETS = 3;

/** The big movement patterns; a cycle has each one the athlete's equipment allows. A pullover trains the lats but isn't a vertical pull. */
const PLANES = ["squat", "hinge", "single_leg", "h_push", "v_push", "h_pull", "v_pull"];
const planeOf = (e: ExerciseInput) => (e.subPattern === "v_pull_pullover" ? undefined : PLANES.find((p) => e.subPattern?.startsWith(p)));
const isLift = (e: ExerciseInput) => e.tier === "main" || e.tier === "secondary" || e.tier === "accessory";

export const dayMinutes = (d: PlanDay): number => d.rows.reduce((s, r) => s + minutesOf({ mode: r.e.mode, sets: r.sets, reps: r.reps, block: r.block }), 0);

export function minimumFor(m: Muscle, days: number, factor: number): number {
  const base = MINIMUM[levelOf(m)][Math.max(1, Math.min(6, days)) - 1];
  return Math.max(Math.min(base, 1), Math.round(base * factor * 2) / 2);
}

/** The big muscles that should stay in proportion to each other. Glutes are left out: every squat, hinge and lunge trains them. */
export const BALANCED: Muscle[] = ["chest", "lats", "mid_back", "quads", "hamstrings"];

/** Sets per muscle over the cycle: weighted total, sets from exercises meant for it, and days it is touched. */
export function muscleVolume(days: PlanDay[], locked: ExerciseInput[][] = []) {
  const zero = () => Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;
  const total = zero(), direct = zero(), exposure = zero();
  const byDay: Record<Muscle, number>[] = [];
  const all = [...days.map((d) => d.rows), ...locked.map((l) => l.map((e): PlanRow => ({ e, block: isArmor(e) ? "warmup" : e.tier === "primer" ? "primer" : e.tier === "warmup" ? "warmup" : "accessory", sets: LOCKED_SETS, reps: "" })))];
  for (const rows of all) {
    const today = zero();
    for (const r of rows) {
      if (r.block === "primer" || !countsAsWork(r.block, r.e)) continue;
      const work = workOf(r.e);
      for (const m of work.direct) { today[m] += r.sets; direct[m] += r.sets; }
      for (const m of work.helps) today[m] += r.sets / 2;
    }
    for (const m of MUSCLES) { total[m] += today[m]; if (today[m] > 0) exposure[m]++; }
    byDay.push(today);
  }
  return { total, direct, exposure, byDay };
}

/** Muscles that at least one available exercise is meant for. A muscle nobody can train with this setup is not a failure. */
const trainable = (pool: ExerciseInput[]): Set<Muscle> => new Set(pool.filter((e) => e.tier !== "warmup" && e.tier !== "recovery" && e.tier !== "primer").flatMap((e) => workOf(e).direct));

export function checkCycle(days: PlanDay[], ctx: CoverageContext, can: Set<Muscle> = trainable(ctx.pool)): Issue[] {
  const out: Issue[] = [];
  const add = (rule: string, detail: string, cost: number, at: { muscle?: Muscle; day?: number; plane?: string } = {}) => out.push({ rule, detail, cost, ...at });
  const n = days.length + ctx.locked.length;
  const v = muscleVolume(days, ctx.locked);
  for (const m of MUSCLES) {
    if (!can.has(m)) continue;
    const level = levelOf(m);
    const weight = (level === "major" ? 4 : ALWAYS_DIRECT.has(m) ? 3 : level === "direct" ? 2 : 1.5) + 3 * (ctx.overdue?.get(m) ?? 0);
    const label = TARGETS[m].label;
    const need = minimumFor(m, n, ctx.factor);
    if (v.total[m] < need) add("muscle.volume", `${label}: ${v.total[m]} sets, needs ${need}`, weight * (0.5 + (need - v.total[m]) / need), { muscle: m });
    const ownExercise = ALWAYS_DIRECT.has(m) ? n >= 2 : n >= 3 && level !== "major" && !COVERED_BY_COMPOUNDS.has(m);
    if (ownExercise && v.direct[m] === 0) add("muscle.direct", `${label}: no exercise of its own`, ALWAYS_DIRECT.has(m) ? 12 : weight, { muscle: m });
    if (n >= 2 && level === "major" && v.exposure[m] < 2) add("muscle.frequency", `${label}: trained on ${v.exposure[m]} day`, 4, { muscle: m });
    if (n >= 2 && ctx.priority.includes(m)) {
      const want = Math.max(2, Math.round((n >= 3 ? PRIORITY_SETS : PRIORITY_SETS - 1) * ctx.factor));
      if (v.direct[m] < want) add("muscle.priority", `${label}: ${v.direct[m]} sets of its own, this position needs ${want}`, 2 + (2 * (want - v.direct[m])) / want, { muscle: m });
    }
  }
  for (const plane of PLANES) {
    if (plane === "v_push" && ctx.thrower) continue;
    if (n >= 2 && ctx.locked.length === 0 && ctx.pool.some((e) => isLift(e) && planeOf(e) === plane) && !days.some((d) => d.rows.some((r) => working(r) && planeOf(r.e) === plane)))
      add("pattern", `no ${plane.replace("_", " ")} work`, 3, { plane });
  }
  const sum = (test: (r: PlanRow) => boolean) => days.reduce((s, d) => s + d.rows.filter((r) => working(r) && test(r)).reduce((a, r) => a + r.sets, 0), 0);
  // presses against rows, pull-downs and rear-delt work; arm isolation is on neither side
  const pull = sum((r) => PULL.test(r.e.subPattern ?? "")), push = sum((r) => PUSH.test(r.e.subPattern ?? "") && !workOf(r.e).direct.includes("triceps"));
  if (ctx.locked.length === 0 && pull < push) add("balance.pull", `${pull} pulling sets, ${push} pressing sets`, 1 + (push - pull) * 0.3, { muscle: "mid_back" });
  if ((v.total.hamstrings + v.total.glutes) / 2 < v.total.quads * 0.8) add("balance.legs", `quads ${v.total.quads}, hamstrings ${v.total.hamstrings}, glutes ${v.total.glutes}`, 1.5, { muscle: "hamstrings" });
  if (ctx.locked.length === 0) {
    const cats = new Set(days.flatMap((d) => d.rows.filter((r) => r.block === "core").map((r) => r.e.coreCategory)));
    const possible = new Set(ctx.pool.filter((e) => e.tier === "core").map((e) => e.coreCategory));
    if (n >= 2 && cats.size < Math.min(3, possible.size)) add("core.variety", `${cats.size} kinds of core work`, 1.5 * (Math.min(3, possible.size) - cats.size));
    if (ctx.rotational && possible.has("rotational_power") && !cats.has("rotational_power")) add("core.rotational", "no rotational power", 3);
  }
  days.forEach((d, i) => {
    const count = d.rows.filter(working).length;
    if (!ctx.limit && count < MIN_WORKING) add("day.thin", `day ${i + 1}: ${count} exercises`, 2 * (MIN_WORKING - count), { day: i });
    if (!ctx.limit && !d.rows.some((r) => r.block === "core")) add("day.core", `day ${i + 1}: no core work`, 2, { day: i });
    if (count > MAX_WORKING) add("day.count", `day ${i + 1}: ${count} exercises`, 3 * (count - MAX_WORKING), { day: i });
    const minutes = dayMinutes(d);
    const cap = ctx.limit ?? FULL_SESSION_MINUTES;
    if (minutes > cap) add("day.minutes", `day ${i + 1}: ${Math.round(minutes)} minutes, limit ${cap}`, 4 + (minutes - cap) * 4, { day: i });
    for (const m of MUSCLES) if (v.byDay[i][m] > DAY_CAP) add("day.overload", `day ${i + 1}: ${v.byDay[i][m]} sets for ${TARGETS[m].label}`, 1 + (v.byDay[i][m] - DAY_CAP) * 0.3, { muscle: m, day: i });
  });
  return out;
}

const RANGE: Partial<Record<Block, [number, number]>> = { main: [3, 5], secondary: [3, 4], accessory: [2, 3], core: [2, 3], warmup: [2, 3] };
const LOWER_MUSCLES = new Set<Muscle>(["quads", "hamstrings", "glutes", "side_glutes", "adductors", "calves"]);
const keyOf = (i: Issue) => `${i.rule}:${i.muscle ?? ""}:${i.day ?? ""}:${i.plane ?? ""}`;
const total = (issues: Issue[]) => issues.reduce((s, i) => s + i.cost, 0);
const part = (r: PlanRow) => (r.e.warmupRole ?? "").split("_")[0];

/** The block a repair exercise joins, or null when it can't be one: heavy lifts are never dropped in as extras. */
function extraBlock(e: ExerciseInput): Block | null {
  if (isArmor(e)) return "warmup";
  if (e.tier === "core") return e.slug === "copenhagen-plank" ? "accessory" : "core";
  if (e.tier === "accessory") return "accessory";
  if (e.tier === "secondary" && !(e.mode === "loaded" && e.attrs.strength >= 7)) return "accessory";
  return null;
}

/** Main, secondary and accessory lifts together; core work comes on top. */
const LIFT_BLOCKS: Block[] = ["main", "secondary", "accessory"];
const MAX_LIFTS = 8;

/** Can this exercise join the day? One per movement, at most two core exercises, never two of a core category. */
function fitsDay(e: ExerciseInput, block: Block, day: PlanDay, without?: PlanRow): boolean {
  const rows = day.rows.filter((r) => r !== without);
  if (rows.some((r) => r.e.id === e.id || (e.subPattern && r.e.subPattern === e.subPattern))) return false;
  if (block === "core") {
    const core = rows.filter((r) => r.block === "core");
    if (core.length >= 2 || core.some((r) => r.e.coreCategory === e.coreCategory)) return false;
  }
  if (block === "accessory" && rows.filter((r) => LIFT_BLOCKS.includes(r.block)).length >= MAX_LIFTS) return false;
  return true;
}

/** Leg work belongs on a leg day and arm work on an upper day when there is a choice. */
function wrongRegion(e: ExerciseInput, block: Block, d: PlanDay): number {
  if (d.region === "full" || block === "core" || block === "warmup") return 0;
  return (d.region === "lower") === workOf(e).direct.some((x) => LOWER_MUSCLES.has(x)) ? 0 : 0.4;
}

interface Edit { apply: () => void; undo: () => void; bias: number }

const rangeOf = (b: Block, low: boolean): [number, number] => { const [lo, hi] = RANGE[b] ?? [1, 9]; return [low ? 2 : lo, hi]; };

/** One set more or less, inside the range of the block. */
function setEdits(r: PlanRow, by: 1 | -1, low: boolean): Edit[] {
  if (!RANGE[r.block] || (r.block === "warmup" && !isArmor(r.e))) return [];
  const [lo, hi] = rangeOf(r.block, low);
  if (by === 1 ? r.sets >= hi : r.sets <= lo) return [];
  return [{ apply: () => { r.sets += by; }, undo: () => { r.sets -= by; }, bias: 0 }];
}

function removeEdit(d: PlanDay, r: PlanRow, bias: number): Edit {
  let at = -1;
  return { apply: () => { at = d.rows.indexOf(r); d.rows.splice(at, 1); }, undo: () => { d.rows.splice(at, 0, r); }, bias };
}

/** Cut one session to its time limit. It always keeps a main lift and one drill of each warm-up part. */
export function fitTime(d: PlanDay, cap: number, low: boolean, cost: () => number): void {
  for (let guard = 0; guard < 60 && dayMinutes(d) > cap; guard++) {
    const warm = d.rows.filter((r) => r.block === "warmup" && !isArmor(r.e));
    const edits: Edit[] = [];
    for (const r of d.rows) {
      if (r.block === "finisher") edits.push(removeEdit(d, r, -3));
      else if (r.block === "primer") edits.push(removeEdit(d, r, -1));
      else if (r.block === "warmup" && !isArmor(r.e)) {
        if (warm.filter((x) => part(x) === part(r)).length > 1) edits.push(removeEdit(d, r, -2));
      } else {
        edits.push(...setEdits(r, -1, low));
        if (r.block !== "main" || d.rows.filter((x) => x.block === "main").length > 1) edits.push(removeEdit(d, r, 0));
      }
    }
    const before = dayMinutes(d);
    let best: { edit: Edit; rate: number } | null = null;
    for (const edit of edits) {
      edit.apply();
      const saved = before - dayMinutes(d);
      const rate = cost() + edit.bias - saved * 0.15;
      edit.undo();
      if (saved > 0 && (!best || rate < best.rate - 1e-9)) best = { edit, rate };
    }
    if (!best) return;
    best.edit.apply();
  }
}

/** For a session rebuilt on its own: what it stops training if it is cut, arms weighing most. */
export function lostWork(before: ReadonlySet<Muscle>, d: PlanDay): number {
  const now = new Set(d.rows.filter((r) => r.block !== "primer" && countsAsWork(r.block, r.e)).flatMap((r) => workOf(r.e).direct));
  return [...before].filter((m) => !now.has(m)).reduce((s, m) => s + (ALWAYS_DIRECT.has(m) ? 6 : levelOf(m) === "major" ? 3 : 1), 0);
}

/**
 * Repair the cycle in place until every check passes or nothing helps any more. Each step tries every small edit that
 * could fix the worst problem and keeps the one that leaves the plan best off. Returns what is still short.
 */
export function repairCycle(days: PlanDay[], ctx: CoverageContext, repsFor: (e: ExerciseInput, block: Block) => string): Issue[] {
  const can = trainable(ctx.pool);
  const low = ctx.factor < 1;
  const usedCount = (id: string) => days.reduce((s, d) => s + d.rows.filter((r) => r.e.id === id).length, 0) + ctx.locked.flat().filter((e) => e.id === id).length;
  // a repeat costs a little, and so does a hold where a moving lift would do
  const repeatCost = (e: ExerciseInput, block: Block) => usedCount(e.id) * 0.3 + (block === "accessory" && e.mode === "hold" ? 0.25 : 0);
  const check = () => checkCycle(days, ctx, can);

  // 1. a session longer than the athlete's limit gives up what costs the least coverage per minute saved
  const cost = () => total(check().filter((i) => i.rule !== "day.minutes"));
  for (const d of days) fitTime(d, ctx.limit ?? FULL_SESSION_MINUTES, low, cost);

  // 2. fix what the check finds, worst first
  let issues = check();
  const stuck = new Set<string>();
  for (let guard = 0; guard < 60; guard++) {
    const target = issues.filter((i) => !stuck.has(keyOf(i))).sort((a, b) => b.cost - a.cost)[0];
    if (!target) break;
    const m = target.muscle;
    const edits: Edit[] = [];
    if ((target.rule === "day.thin" || target.rule === "day.core") && target.day !== undefined) {
      const d = days[target.day];
      for (const e of ctx.pool) {
        const block = extraBlock(e);
        if (!block || block === "warmup" || (target.rule === "day.core" && block !== "core") || !fitsDay(e, block, d)) continue;
        const row: PlanRow = { e, block, sets: 2, reps: repsFor(e, block) };
        edits.push({ apply: () => { d.rows.push(row); }, undo: () => { d.rows.splice(d.rows.indexOf(row), 1); }, bias: wrongRegion(e, block, d) + repeatCost(e, block) });
      }
    } else if (target.rule.startsWith("day.") && target.day !== undefined) {
      const d = days[target.day];
      for (const r of d.rows.filter(working)) {
        if (r.block !== "main" || target.rule !== "day.count") edits.push(...setEdits(r, -1, low));
        if (r.block === "accessory" || r.block === "core" || r.block === "finisher") edits.push(removeEdit(d, r, 0.1));
      }
    } else {
      const wanted = ctx.pool.filter((e) => {
        if (!extraBlock(e)) return false;
        if (target.plane) return planeOf(e) === target.plane;
        if (target.rule === "core.rotational") return e.coreCategory === "rotational_power";
        if (target.rule === "core.variety") return e.tier === "core";
        if (target.rule === "balance.pull") return PULL.test(e.subPattern ?? "");
        return !!m && (workOf(e).direct.includes(m) || (target.rule === "muscle.frequency" && workOf(e).helps.includes(m)));
      });
      for (const d of days) {
        for (const r of d.rows) {
          const work = workOf(r.e);
          if (m && (work.direct.includes(m) || work.helps.includes(m))) edits.push(...setEdits(r, 1, low));
          if (target.rule === "balance.pull" && PUSH.test(r.e.subPattern ?? "")) edits.push(...setEdits(r, -1, low));
          if (target.rule === "balance.legs" && work.direct.includes("quads")) edits.push(...setEdits(r, -1, low));
        }
        for (const e of wanted) {
          const block = extraBlock(e)!;
          const bias = wrongRegion(e, block, d) + repeatCost(e, block);
          const row: PlanRow = { e, block, sets: 2, reps: repsFor(e, block) };
          if (fitsDay(e, block, d)) edits.push({ apply: () => { d.rows.push(row); }, undo: () => { d.rows.splice(d.rows.indexOf(row), 1); }, bias: bias + 0.05 });
          for (const old of d.rows) {
            if (old.block !== block && !(old.block === "accessory" && block === "core") && !(old.block === "core" && block === "accessory")) continue;
            if (old.block === "warmup" ? !isArmor(old.e) : !working(old)) continue;
            // a gym day always keeps a core exercise
            if (old.block === "core" && block !== "core" && d.rows.filter((r) => r.block === "core").length < 2) continue;
            if (!fitsDay(e, block, d, old)) continue;
            const at = d.rows.indexOf(old);
            const next: PlanRow = { ...row, sets: Math.min(old.sets, rangeOf(block, low)[1]) };
            edits.push({ apply: () => { d.rows[at] = next; }, undo: () => { d.rows[at] = old; }, bias: bias + 0.02 });
          }
        }
      }
    }
    const now = total(issues);
    let best: { edit: Edit; score: number } | null = null;
    for (const edit of edits) {
      edit.apply();
      const score = total(check()) + edit.bias;
      edit.undo();
      if (!best || score < best.score - 1e-9) best = { edit, score };
    }
    if (best && best.score < now - 1e-9) { best.edit.apply(); stuck.clear(); }
    else stuck.add(keyOf(target));
    issues = check();
  }
  return issues;
}
