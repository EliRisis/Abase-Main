// Set/rep prescription. Prescription belongs to the ROLE an exercise fills in a
// session, not to the exercise itself: a squat is "4 x 4-6 heavy" in a strength
// slot, "4 x 3 fast at ~65%" in a power slot and "3 x 12-15 short rest" in a
// conditioning slot. Admin-defined per-(exercise, role) rows override the defaults.
import type { ExperienceLevel, IntensityLevel, PrescriptionMode } from "../database.types";
import type { Attribute } from "./attributes";
import { drillPlan } from "./field";

export type Block = "warmup" | "primer" | "main" | "secondary" | "accessory" | "core" | "finisher";

/** Working sets a gym block may carry: a main lift gets the most, an accessory the least. */
export const GYM_BLOCK_SETS: Partial<Record<Block, [number, number]>> = { primer: [2, 4], main: [3, 5], secondary: [3, 4], accessory: [2, 4], core: [2, 3], finisher: [2, 4] };

export interface RolePrescription {
  sets: number;
  reps: string;
  loadPct: number | null;
  tempo: string | null;
}
export interface Rx {
  sets: number;
  reps: string;
  restSeconds: number | null;
  loadPct: number | null;
  note: string | null;
}
export interface RxContext {
  intensity: IntensityLevel;
  /** 20-100. Already includes deload / taper / phase / game-day scaling. */
  volumePct: number;
  level: ExperienceLevel | null;
  block: Block;
  /** The athlete flagged an area this exercise loads: keep it, but go easy. */
  goEasy?: boolean;
  /** This role is one of the athlete's "extra focus" areas: one more set on main and secondary work. */
  focus?: boolean;
  /** Conditioning is dosed for the sport: a lineman rests like between plays, a midfielder barely does. */
  who?: { positionSlug?: string; sportSlug?: string };
}

interface Base {
  sets: number;
  reps: string;
  rest: number | null;
  load?: number;
  cue?: string;
}

const CUE: Record<Attribute, string> = {
  strength: "Controlled reps, full rest between sets",
  power: "Explosive: move fast, stop the set if speed drops",
  speed: "Full recovery between reps so every rep is at top speed",
  agility: "Sharp, low cuts at full effort",
  coordination: "Smooth and precise; quality over speed",
  conditioning: "Keep the rest short and keep moving",
  mobility: "Slow and controlled; breathe into the end range",
};

type Table = Partial<Record<Attribute, Base>> & { _: Base };

const BASE_HIGH: Record<PrescriptionMode, Table> = {
  loaded: {
    strength: { sets: 4, reps: "4-6", rest: 150, load: 82 },
    power: { sets: 4, reps: "3", rest: 120, load: 65 },
    conditioning: { sets: 3, reps: "12-15", rest: 45, load: 45 },
    speed: { sets: 3, reps: "3-5", rest: 120, load: 60 },
    mobility: { sets: 2, reps: "8-10", rest: 30 },
    coordination: { sets: 3, reps: "5 / side", rest: 60, cue: "Slow and controlled, light weight, own every position" },
    agility: { sets: 3, reps: "6 / side", rest: 60, cue: "Controlled; build stability for cutting" },
    _: { sets: 3, reps: "8-10", rest: 75, load: 65 },
  },
  ballistic: {
    power: { sets: 4, reps: "4", rest: 90 },
    speed: { sets: 3, reps: "3", rest: 90 },
    strength: { sets: 3, reps: "5", rest: 90 },
    conditioning: { sets: 3, reps: "8", rest: 45 },
    mobility: { sets: 2, reps: "6", rest: 30 },
    _: { sets: 3, reps: "5", rest: 60 },
  },
  bodyweight: {
    strength: { sets: 3, reps: "8-12", rest: 75 },
    power: { sets: 3, reps: "6", rest: 75 },
    conditioning: { sets: 3, reps: "15", rest: 30 },
    mobility: { sets: 2, reps: "10", rest: 20 },
    _: { sets: 3, reps: "8 / side", rest: 45 },
  },
  drill: {
    speed: { sets: 5, reps: "20 yd", rest: 90 },
    agility: { sets: 5, reps: "1 rep, full speed", rest: 60 },
    conditioning: { sets: 6, reps: "30 yd", rest: 45 },
    strength: { sets: 4, reps: "20 yd", rest: 90 },
    power: { sets: 4, reps: "20 yd", rest: 90 },
    mobility: { sets: 2, reps: "30 s", rest: 20 },
    _: { sets: 3, reps: "20 yd", rest: 45 },
  },
  hold: {
    strength: { sets: 3, reps: "30 s", rest: 45 },
    mobility: { sets: 2, reps: "45 s", rest: 15 },
    _: { sets: 3, reps: "20 s / side", rest: 30 },
  },
  interval: {
    conditioning: { sets: 6, reps: "30 s on / 30 s off", rest: null },
    speed: { sets: 6, reps: "10 s max / 50 s easy", rest: null },
    _: { sets: 5, reps: "30 s on / 30 s off", rest: null },
  },
  steady: {
    conditioning: { sets: 1, reps: "20 min", rest: null, cue: "Steady, conversational pace" },
    mobility: { sets: 1, reps: "10 min", rest: null, cue: "Easy pace" },
    _: { sets: 1, reps: "15 min", rest: null, cue: "Steady, conversational pace" },
  },
  mobility: {
    mobility: { sets: 2, reps: "8-10 / side", rest: 15 },
    _: { sets: 2, reps: "8 / side", rest: 15 },
  },
};

/** Explicit moderate-intensity variants where "same thing with fewer sets" isn't the right change. */
const MODERATE_OVERRIDE: Partial<Record<PrescriptionMode, Partial<Record<Attribute, Base>>>> = {
  loaded: {
    strength: { sets: 3, reps: "8-10", rest: 90, load: 70 },
    power: { sets: 3, reps: "5", rest: 90, load: 50 },
  },
  drill: {
    speed: { sets: 4, reps: "20 yd", rest: 75, cue: "Smooth acceleration at about 90% effort" },
    agility: { sets: 4, reps: "1 rep, controlled", rest: 60, cue: "Technique first, about 85% effort" },
  },
  ballistic: {
    power: { sets: 3, reps: "5", rest: 75, cue: "Crisp and submaximal: every rep fast and clean" },
  },
};

/** Drills run as a set course: one run through is the rep, whatever its length. */
const COURSE_DRILL = /(\bdrill\b|footwork|route run|burst|full-court|half-court|court tempo|court width|court repeat|baseline shuttle|home-to-first|base-path|round-the-bases|ladder|shuffle|footwork|shuttle|gasser|reaction|mirror|closeout|cone|\b(t|w|y|l|box|drop-step|pocket slide|5-0-5)[- ]drill\b|5-0-5|figure-8|zig-zag|court line)/i;

/** The distance a drill is named for, "1 rep" for a course, or null to keep the general rule. */
export function drillDistance(name: string): string | null {
  const named = /^(\d+)-(yard|meter)\b/i.exec(name);
  if (named) return `${named[1]} ${named[2].toLowerCase() === "yard" ? "yd" : "m"}`;
  const flying = /^flying (\d+)$/i.exec(name);
  if (flying) return `${flying[1]} yd`;
  return COURSE_DRILL.test(name) ? "1 rep" : null;
}

function tempoCue(tempo: string | null): string | null {
  if (!tempo) return null;
  if (tempo === "explosive") return CUE.power;
  if (tempo === "controlled") return CUE.strength;
  if (tempo === "moderate") return "Steady tempo, no grinding reps";
  return tempo;
}

const GO_EASY = "you flagged an area this loads, so go lighter and stop well short of discomfort";

/** Sets-only scaling used for volume, level and go-easy. Never below 1 (2 for main lifts unless heavily cut). */
function scaleSets(sets: number, ctx: RxContext): number {
  let s = sets;
  if (ctx.level === "beginner" && (ctx.block === "main" || ctx.block === "secondary") && s > 2) s -= 1;
  s = Math.round((s * ctx.volumePct) / 100);
  const floor = ctx.block === "main" && ctx.volumePct >= 50 ? 2 : 1;
  s = Math.max(floor, s);
  if (ctx.focus && (ctx.block === "main" || ctx.block === "secondary") && ctx.intensity !== "low") s = Math.min(6, s + 1);
  if (ctx.goEasy) s = Math.max(1, Math.ceil(s / 2));
  return s;
}

/** Secondary and accessory lifts are not prescribed like the main lift of the day. */
function blockAdjust(base: Base, mode: PrescriptionMode, role: Attribute, block: Block): Base {
  if (block === "main") return base;
  if (block === "primer") return { ...base, sets: Math.min(base.sets, 3) };
  if (block === "core") return { ...base, sets: Math.min(3, Math.max(2, base.sets - (mode === "loaded" ? 1 : 0))) };
  if (mode === "loaded" && role === "strength") {
    return block === "secondary"
      ? { sets: 3, reps: "6-8", rest: 90, load: 75 }
      : { sets: 3, reps: "8-12", rest: 60, load: 65 };
  }
  if (block === "accessory" || block === "finisher") return { ...base, sets: Math.max(2, base.sets - 1) };
  return base;
}

export function prescribe(
  exercise: { mode: PrescriptionMode; name: string; slug?: string | null; warmupRole?: string | null; tier?: string | null },
  role: Attribute,
  ctx: RxContext,
  override?: RolePrescription | null,
): Rx {
  const table = BASE_HIGH[exercise.mode];
  let base: Base = table[role] ?? table._;
  const moderate = ctx.intensity !== "high";

  // field and court drills carry their own distance, sets and rest (field.ts); their how-to line replaces the general cue
  const plan = override ? null : drillPlan(exercise.slug, role, ctx.who);
  if (plan) {
    const pace = plan.kind === "start" || plan.kind === "top" || plan.kind === "cut";
    // conditioning that finishes another day stays short; on its own day it gets every set
    const full = ctx.block === "finisher" && plan.sets > 4 ? plan.sets - 2 : plan.sets;
    const sets = moderate && full > 2 ? full - (plan.kind === "skill" ? 0 : 1) : full;
    const parts = [moderate && pace ? "At about 90 percent effort today" : null, ctx.goEasy ? GO_EASY : null].filter(Boolean);
    return {
      // one run-through is never worth setting up for, except a steady run or a flagged area
      sets: plan.sets === 1 ? 1 : ctx.intensity === "low" ? Math.min(2, scaleSets(sets, ctx)) : ctx.goEasy ? scaleSets(sets, ctx) : Math.max(2, scaleSets(sets, ctx)),
      reps: plan.dose, restSeconds: plan.rest, loadPct: null, note: parts.length ? parts.join(" · ") : null,
    };
  }

  if (override) {
    base = { sets: override.sets, reps: override.reps, rest: base.rest ?? null, load: override.loadPct ?? undefined, cue: tempoCue(override.tempo) ?? base.cue };
    if (moderate) base = { ...base, sets: Math.max(2, base.sets - 1), load: base.load ? Math.max(30, base.load - 10) : undefined };
  } else if (moderate) {
    const o = MODERATE_OVERRIDE[exercise.mode]?.[role];
    if (o) base = o;
    else base = { ...base, sets: Math.max(2, base.sets - 1), load: base.load ? Math.max(30, base.load - 10) : undefined };
  }

  if (!override) base = blockAdjust(base, exercise.mode, role, ctx.block);
  let sets = scaleSets(base.sets, ctx);
  let loadPct = base.load ?? null;
  if (ctx.level === "beginner" && loadPct) loadPct = Math.max(30, loadPct - 5);
  if (ctx.goEasy && loadPct) loadPct = Math.max(30, loadPct - 15);
  if (ctx.intensity === "low" && exercise.mode !== "mobility" && exercise.mode !== "steady") sets = Math.min(sets, 2);
  // only the general "N yd" defaults are replaced; an admin override or a timed prescription stands
  // a position drill is a run through a set course: one rep, whatever its length
  const reps = !override && exercise.mode === "drill" && / yd$/.test(base.reps) ? (drillDistance(exercise.name) ?? (exercise.tier === "skill" ? "1 rep" : base.reps)) : base.reps;
  if (parseInt(reps, 10) >= 300) sets = Math.min(sets, 3);
  // a steady run is one continuous effort
  if (exercise.mode === "steady") sets = 1;

  const parts: string[] = [];
  parts.push(base.cue ?? CUE[role]);
  if (loadPct && exercise.mode === "loaded") parts.push(`about ${loadPct}% of your max`);
  if (ctx.goEasy) parts.push(GO_EASY);
  const note = parts.join(" · ").slice(0, 200);

  return { sets, reps, restSeconds: base.rest ?? null, loadPct, note };
}

const MINUTES_PER_SET: Record<PrescriptionMode, number> = {
  loaded: 2.5,
  ballistic: 1.6,
  bodyweight: 1.4,
  drill: 1.2,
  hold: 1.0,
  interval: 1.0,
  steady: 1.0,
  mobility: 1.8,
};

/** In the gym the block decides the pace: long rests on a main lift, accessories and core paired up. */
const GYM_MINUTES_PER_SET: Partial<Record<Block, number>> = { primer: 1.6, main: 3, secondary: 2.25, accessory: 1.5, core: 1.25 };

/** Doing one set of a field drill and getting back to the start. */
const WORK_SECONDS = 20;

interface Timed { mode: PrescriptionMode; sets: number; reps: string; block?: Block; /** Field and court work: the rest is most of the time. */ restSeconds?: number | null }

/** Unrounded minutes for one exercise. */
export function minutesOf(i: Timed): number {
  const named = /(\d+)\s*min/.exec(i.reps);
  if (i.mode === "steady") return named ? Number(named[1]) : 10;
  if (i.restSeconds) return (i.sets * (i.restSeconds + WORK_SECONDS)) / 60;
  if (i.mode === "drill" && named) return i.sets * Number(named[1]);
  const pace = i.block ? GYM_MINUTES_PER_SET[i.block] : undefined;
  // only weights need the longer rests; a bodyweight main lift keeps its own pace
  return i.sets * (pace !== undefined && (i.mode === "loaded" || pace < MINUTES_PER_SET[i.mode]) ? pace : MINUTES_PER_SET[i.mode]);
}

/** `extra` = minutes that are not in the list, such as the warm-up routine. */
export function estimateMinutes(items: Timed[], extra = 0): number {
  const total = items.reduce((s, i) => s + minutesOf(i), extra);
  return Math.min(120, Math.max(10, Math.round(total / 5) * 5));
}
