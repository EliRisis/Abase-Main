import { Clock } from "@/components/icons";
import type { LoadKind } from "@/lib/equipment";
import { clock, fieldSpec, type Session } from "@/lib/program/sessions";
import { FIELD_WARMUP, GYM_RAMP_NOTE, GYM_WARMUP, WARMUP_MINUTES } from "@/lib/program/warmup";
import { howTo } from "@/lib/program/field";
import { categoryOf, countsAsWork, sessionMuscles } from "@/lib/program/muscles";
import { cn } from "@/lib/utils";

export interface ExerciseLine {
  id: string;
  name: string;
  block: string;
  sets: number;
  reps: string;
  restSeconds: number | null;
  targetWeight: number | null;
  unit: string;
  note: string | null;
  /** For the category and the "Trains" line: what the exercise is. */
  slug?: string | null;
  subPattern?: string | null;
  muscles?: string[] | null;
  tier?: string | null;
  /** What it is loaded with, shown while there is no target weight yet. */
  load: LoadKind | null;
  /** e.g. "Last time 185 x 5,5,5: time to go up." */
  loadReason?: string | null;
}

/** Everything a session trains, worked out from its exercises: the line under the title. */
export function TrainsLine({ rows, className }: { rows: { block: string; slug?: string | null; subPattern?: string | null; muscles?: string[] | null }[]; className?: string }) {
  const { trains, helps } = sessionMuscles(rows);
  if (trains.length === 0) return null;
  return (
    <span className={cn("block text-caption text-muted", className)}>
      <span className="block">
        <span className="font-semibold text-foreground">Trains:</span> {trains.join(", ")}
      </span>
      {helps.length > 0 && (
        <span className="mt-0.5 block">
          <span className="font-semibold">Also works:</span> {helps.join(", ")}
        </span>
      )}
    </span>
  );
}

/**
 * A session's exercises as one list in the order they are done, each with its category. The numbers fit the room:
 *   weight room  ->  sets x reps and load are the big numbers
 *   field        ->  distance / time and rest are the big numbers
 *   recovery     ->  a plain checklist
 */
export function SessionExercises({ session, lines, warmup = "open" }: { session: Session; lines: ExerciseLine[]; warmup?: "open" | "closed" | "none" }) {
  // blocks built before the fixed routine carry their own warm-up drills: the routine replaces them
  const work = lines.filter((l) => countsAsWork(l.block, l));
  const easy = session === "recovery" || work.every((l) => categoryOf(l) === "Mobility");
  return (
    <div className="flex flex-col gap-section">
      {!easy && warmup !== "none" && <WarmupRoutine session={session} open={warmup === "open"} />}
      <ul className={cn("flex flex-col", session === "recovery" ? "divide-y divide-border surface-inset" : "gap-1")}>
        {work.map((l) => (
          <li key={l.id}>{session === "weight_room" ? <WeightRow l={l} /> : session === "field" ? <FieldRow l={l} /> : <RecoveryRow l={l} />}</li>
        ))}
      </ul>
    </div>
  );
}

/** The warm-up, the same every day, on top of every gym, field and court session. */
export function WarmupRoutine({ session, open = true }: { session: Session; open?: boolean }) {
  const moves = session === "field" ? FIELD_WARMUP : GYM_WARMUP;
  return (
    <details className="surface-inset group" open={open}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2">
        <span className="text-subheading">Warm-up</span>
        <span className="text-caption text-muted">
          About {WARMUP_MINUTES} min, same every day <span aria-hidden className="inline-block transition-transform group-open:rotate-180">▾</span>
        </span>
      </summary>
      <ol className="flex flex-col divide-y divide-border border-t border-border px-3">
        {moves.map((m) => (
          <li key={m.name} className="flex items-baseline justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block text-body">{m.name}</span>
              <span className="block text-caption text-muted">{m.how}</span>
            </span>
            <span className="shrink-0 text-body tabular-nums text-muted">{m.dose}</span>
          </li>
        ))}
      </ol>
      {session !== "field" && <p className="border-t border-border px-3 py-2 text-caption text-muted">{GYM_RAMP_NOTE}</p>}
    </details>
  );
}

/** "Barbell Row, Back": the exercise and what it is for. */
export function ExerciseName({ name, category }: { name: string; category: string }) {
  return (
    <>
      {name}, <span className="text-primary-text">{category}</span>
    </>
  );
}

function Meta({ l }: { l: ExerciseLine }) {
  return (
    <>
      {l.note && <p className="mt-1 text-caption text-muted">{l.note}</p>}
      {l.loadReason && <p className="mt-1 text-caption text-primary-text">{l.loadReason}</p>}
    </>
  );
}

/** The load tile while there is no target weight: only real bodyweight work says so. */
const NO_TARGET: Record<LoadKind, { value: string; label: string }> = {
  weight: { value: "Pick", label: "weight" },
  band: { value: "Band", label: "load" },
  bodyweight: { value: "BW", label: "load" },
};

/** Weight room: name on the left, SETS x REPS and LOAD as scoreboard numerals on the right. */
function WeightRow({ l }: { l: ExerciseLine }) {
  return (
    <div className="surface-inset flex items-center justify-between gap-3 px-3 py-3">
      <div className="min-w-0">
        <p className="text-subheading"><ExerciseName name={l.name} category={categoryOf(l)} /></p>
        <Meta l={l} />
        {l.restSeconds ? <p className="mt-1 text-caption text-muted">Rest {clock(l.restSeconds)}</p> : null}
      </div>
      <div className="flex shrink-0 items-stretch gap-1">
        <div className="flex min-w-14 flex-col items-center justify-center bg-surface-raised px-2 py-2">
          <span className="text-stat-sm">
            {l.sets}
            <span className="text-muted">×</span>
            {l.reps}
          </span>
          <span className="text-label-sm mt-1 text-muted">sets × reps</span>
        </div>
        {l.targetWeight ? (
          <div className="flex min-w-14 flex-col items-center justify-center bg-primary px-2 py-2 text-primary-foreground">
            <span className="text-stat-sm">{l.targetWeight}</span>
            <span className="text-label-sm mt-1">{l.unit}</span>
          </div>
        ) : l.load ? (
          <div className="flex min-w-14 flex-col items-center justify-center border border-border px-2 py-2 text-muted">
            <span className="text-stat-sm">{NO_TARGET[l.load].value}</span>
            <span className="text-label-sm mt-1">{NO_TARGET[l.load].label}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

const UNIT_LABEL = { yd: "yards", m: "meters", s: "sec", min: "min" } as const;

/** Field: name on top, then REPS, DISTANCE / TIME and REST as three equal tiles. */
function FieldRow({ l }: { l: ExerciseLine }) {
  const spec = fieldSpec(l.reps);
  const how = howTo(l.slug);
  return (
    <div className="surface-inset px-3 py-3">
      <p className="text-subheading"><ExerciseName name={l.name} category={categoryOf(l)} /></p>
      {how && <p className="mt-1 text-body text-muted">{how}</p>}
      <Meta l={l} />
      <div className="mt-2 grid grid-cols-3 gap-1">
        <Tile value={String(l.sets)} label={spec.amount ? "reps" : "sets"} />
        <Tile value={spec.amount ? String(spec.amount) : l.reps} label={spec.unit ? UNIT_LABEL[spec.unit] : "per set"} small={!spec.amount} />
        <Tile value={l.restSeconds ? clock(l.restSeconds) : "-"} label="rest" muted icon />
      </div>
    </div>
  );
}

function Tile({ value, label, small, muted, icon }: { value: string; label: string; small?: boolean; muted?: boolean; icon?: boolean }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-2 py-2", muted ? "border border-border" : "bg-surface-raised")}>
      <span className={cn(small ? "text-heading leading-none" : "text-stat-sm", muted && "text-muted")}>{value}</span>
      <span className="text-label-sm mt-1 flex items-center gap-1 text-muted">
        {icon && <Clock size={10} strokeWidth={3} />}
        {label}
      </span>
    </div>
  );
}

/** Recovery: a quiet checklist line. */
function RecoveryRow({ l }: { l: ExerciseLine }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-3 py-3">
      <div className="min-w-0">
        <p className="text-subheading"><ExerciseName name={l.name} category={categoryOf(l)} /></p>
        {l.note && <p className="mt-1 text-caption text-muted">{l.note}</p>}
      </div>
      <span className="shrink-0 text-body tabular-nums text-muted">
        {l.sets} × {l.reps}
      </span>
    </div>
  );
}
