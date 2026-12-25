"use client";

import { ExerciseName } from "@/components/session/session-exercises";
import { Check, CheckCheck } from "@/components/icons";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveSetsAction, updateSetAction } from "@/app/(app)/log/[progressLogId]/actions";
import { Button } from "@/components/ui/button";
import { useRestTimer } from "@/components/workout/rest-timer";
import { clock } from "@/lib/program/sessions";
import { parseReps, parseWeight, type Parsed, type WeightUnit } from "@/lib/parse-input";
import { cn } from "@/lib/utils";

export interface LoggerSet {
  id: string;
  setNumber: number;
  /** Pre-filled: what they logged, else the prescription. */
  reps: number | null;
  weight: number | null;
  completed: boolean;
  /** What they did on this set last time, e.g. "185 × 5". */
  previous?: string | null;
}

export interface ExerciseLoggerProps {
  name: string;
  /** What it is for: "Barbell Row, Back". */
  category?: string;
  prescription: string;
  note: string | null;
  restSeconds: number | null;
  /** "Last time: 185 lb × 5, 5, 5" */
  lastTime: string | null;
  /** Show reps as a number to adjust (false for "20 yd", "30 s"...). */
  countsReps: boolean;
  /** Show a weight to adjust (loaded work, or anything already logged with weight). */
  showWeight: boolean;
  unit: string;
  sets: LoggerSet[];
}

/** One number cell in a set row. Free text while typing; parsed and cleaned up when the field is left. */
function NumberCell({
  label,
  value,
  parse,
  numeric,
  onCommit,
  className,
}: {
  label: string;
  value: number | null;
  parse: (raw: string) => Parsed<number>;
  numeric?: boolean;
  onCommit: (v: number, hint?: string) => void;
  className?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = text ?? (value != null ? String(value) : "");
  function commit() {
    if (text === null) return;
    if (text.trim() === "") {
      setText(null);
      setError(null);
      return;
    }
    const r = parse(text);
    if (!r.ok) {
      setError(r.error);
      toast.error(r.error);
      return;
    }
    setError(null);
    setText(null);
    onCommit(r.value, r.hint);
  }
  return (
    <input
      type="text"
      inputMode={numeric ? "numeric" : "decimal"}
      autoComplete="off"
      aria-label={label}
      aria-invalid={error ? true : undefined}
      value={shown}
      placeholder="0"
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className={cn(
        "text-stat-sm h-12 min-w-0 shrink-0 rounded-control border bg-background text-center outline-none focus-visible:ring-2 focus-visible:ring-ring",
        error ? "border-danger" : "border-border-strong",
        className,
      )}
    />
  );
}

export function ExerciseLogger(props: ExerciseLoggerProps) {
  const [sets, setSets] = useState(props.sets);
  const [pending, start] = useTransition();
  const timer = useRestTimer();
  const weightUnit: WeightUnit = props.unit === "kg" ? "kg" : "lb";
  const allDone = sets.every((s) => s.completed);

  function patch(id: string, change: Partial<LoggerSet>) {
    setSets((prev) => prev.map((s) => (s.id === id ? { ...s, ...change } : s)));
    const target = sets.find((s) => s.id === id);
    // values on a set already ticked off are saved as they change; unticked sets save when ticked
    if (target?.completed && (change.reps !== undefined || change.weight !== undefined)) {
      void updateSetAction(id, { repsCompleted: change.reps ?? undefined, weight: change.weight ?? undefined }).catch(() => toast.error("Couldn't save that change."));
    }
  }

  function toggle(s: LoggerSet) {
    const next = !s.completed;
    setSets((prev) => prev.map((x) => (x.id === s.id ? { ...x, completed: next } : x)));
    if (next) timer.tick(s.id, props.restSeconds);
    else timer.untick(s.id);
    void updateSetAction(s.id, next ? { completed: true, repsCompleted: props.countsReps ? s.reps : null, weight: props.showWeight ? s.weight : null } : { completed: false }).catch(() => {
      toast.error("Couldn't save that set. Check your connection.");
      setSets((prev) => prev.map((x) => (x.id === s.id ? { ...x, completed: !next } : x)));
      if (next) timer.untick(s.id);
    });
  }

  function allAsPrescribed() {
    const todo = sets.filter((s) => !s.completed);
    if (todo.length === 0) return;
    setSets((prev) => prev.map((s) => ({ ...s, completed: true })));
    timer.finish(todo.map((s) => s.id));
    start(async () => {
      try {
        await saveSetsAction(todo.map((s) => ({ id: s.id, repsCompleted: props.countsReps ? s.reps : null, weight: props.showWeight ? s.weight : null, completed: true })));
      } catch {
        toast.error("Couldn't save. Check your connection.");
        setSets((prev) => prev.map((s) => (todo.some((t) => t.id === s.id) ? { ...s, completed: false } : s)));
        for (const s of todo) timer.untick(s.id);
      }
    });
  }

  return (
    <div className="surface-card flex flex-col overflow-hidden">
      <div className="plate flex items-start justify-between gap-3 px-card-sm py-3">
        <div className="min-w-0">
          <h2 className="text-heading">{props.category ? <ExerciseName name={props.name} category={props.category} /> : props.name}</h2>
          <p className="mt-1 text-caption text-muted">
            {props.prescription}
            {props.restSeconds ? ` · rest ${clock(props.restSeconds)}` : ""}
          </p>
          {props.lastTime && <p className="text-caption text-muted">{props.lastTime}</p>}
          {props.note && <p className="mt-1 text-caption text-muted">{props.note}</p>}
        </div>
        <Button type="button" size="sm" variant={allDone ? "ghost" : "secondary"} disabled={allDone || pending} onClick={allAsPrescribed} className="shrink-0">
          <CheckCheck size={14} /> {allDone ? "Done" : "As prescribed"}
        </Button>
      </div>
      <div className="flex flex-col gap-2 p-card-sm">
        {/* Read left to right like Strong: Set · Previous · Weight · Reps · Check. */}
        <div className="text-label-sm flex items-center gap-1 text-muted">
          <span className="w-7 shrink-0 text-center">Set</span>
          <span className="min-w-0 flex-1">Previous</span>
          {props.showWeight && <span className="w-[4.5rem] shrink-0 text-center">{props.unit}</span>}
          <span className="w-14 shrink-0 text-center">Reps</span>
          <span className="w-12 shrink-0" aria-hidden="true" />
        </div>
        {sets.map((s) => (
          <div key={s.id} className={cn("flex items-center gap-1", s.completed && "[&>*:not(button)]:opacity-60")}>
            <span className="text-stat-sm w-7 shrink-0 text-center text-muted">{s.setNumber}</span>
            <span className="min-w-0 flex-1 truncate text-caption text-muted">{s.previous ?? "-"}</span>
            {props.showWeight && (
              <NumberCell
                label={`Set ${s.setNumber} weight in ${props.unit}`}
                value={s.weight}
                parse={(raw) => parseWeight(raw, weightUnit)}
                onCommit={(v, hint) => {
                  if (hint) toast(hint);
                  patch(s.id, { weight: v });
                }}
                className="w-[4.5rem]"
              />
            )}
            {props.countsReps ? (
              <NumberCell label={`Set ${s.setNumber} reps`} value={s.reps} parse={parseReps} numeric onCommit={(v) => patch(s.id, { reps: v })} className="w-14" />
            ) : (
              <span className="text-heading flex h-12 min-w-14 shrink-0 items-center justify-center px-1 text-muted">{props.prescription.split("×").pop()?.trim()}</span>
            )}
            <button
              type="button"
              onClick={() => toggle(s)}
              aria-pressed={s.completed}
              aria-label={`Mark set ${s.setNumber} complete`}
              className={cn(
                "press flex h-12 w-12 shrink-0 items-center justify-center rounded-control border-2",
                s.completed ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted hover:border-foreground hover:text-foreground",
              )}
            >
              <Check size={20} strokeWidth={3} className={s.completed ? "check-draw" : undefined} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
