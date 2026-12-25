import { loadKind, type LoadKind } from "@/lib/equipment";
import { Clock, X } from "@/components/icons";
import Link from "next/link";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { notFound, redirect } from "next/navigation";
import { SessionIcon } from "@/components/session/session-ui";
import { TrainsLine, WarmupRoutine } from "@/components/session/session-exercises";
import { CompleteAllButton } from "@/components/workout/complete-all-button";
import { ExerciseLogger, type LoggerSet } from "@/components/workout/exercise-logger";
import { FieldLogger } from "@/components/workout/field-logger";
import { FinishWorkoutButton } from "@/components/workout/finish-workout-button";
import { RestBar, RestTimerProvider } from "@/components/workout/rest-timer";
import { RecoveryLogger } from "@/components/workout/recovery-logger";
import { categoryOf } from "@/lib/program/muscles";
import { parseRepRange } from "@/lib/program/overload";
import { howTo } from "@/lib/program/field";
import { fieldSpec, type Session } from "@/lib/program/sessions";
import { loadUserSurface, sessionHint, sessionLabel, surfaceWord } from "@/lib/program/surface";
import { lastLogged } from "@/lib/program/service";
import { whyNoteFor } from "@/lib/program/why";
import { requireOnboardedProfile } from "@/lib/auth/require-profile";
import { createClient } from "@/lib/supabase/server";
import { sessionTitle } from "@/lib/program/schedule";
import type { PrescriptionMode, Tables, TrainingSetting } from "@/lib/database.types";
import { Callout } from "@/components/ui/callout";

/** "Lower-Body Strength": the session's own name, for the tab title. */
async function sessionName(progressLogId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("progress_logs").select("workout:workouts(name), day:user_program_days(title)").eq("id", progressLogId).maybeSingle();
  const day = (data?.day as unknown as { title: string | null } | null)?.title;
  const workout = (data?.workout as unknown as { name: string } | null)?.name;
  return day ? sessionTitle(day) : (workout ?? null);
}

export async function generateMetadata({ params }: { params: Promise<{ progressLogId: string }> }) {
  const name = await sessionName((await params).progressLogId);
  return { title: name ? `Log · ${name}` : "Log session" };
}

type ProgressLogWithWorkout = Tables<"progress_logs"> & {
  workout: Pick<Tables<"workouts">, "id" | "name" | "description" | "estimated_minutes" | "why_note"> | null;
  day: Pick<Tables<"user_program_days">, "id" | "title" | "why_note" | "est_minutes" | "note"> | null;
};
type ExerciseMeta = { id: string; name: string; prescription_mode: PrescriptionMode; setting: TrainingSetting; required_equipment: string[]; slug: string; exercise_tier: string | null; sub_pattern: string | null; muscle_groups: string[] } | null;
type SetLog = Tables<"exercise_logs">;
const whatOf = (e: ExerciseMeta) => ({ slug: e?.slug ?? null, subPattern: e?.sub_pattern ?? null, muscles: e?.muscle_groups ?? [], tier: e?.exercise_tier ?? null });

interface Card {
  key: string;
  exerciseId: string | null;
  name: string;
  sets: number;
  reps: string;
  rest: number | null;
  note: string | null;
  target: number | null;
  unit: string;
  mode: PrescriptionMode | null;
  load: LoadKind | null;
  session: Session;
  what: { slug: string | null; subPattern: string | null; muscles: string[]; tier: string | null };
  /** warmup / primer / main / secondary / accessory / core / finisher; null for module workouts, which have no blocks. */
  block: string | null;
  logs: SetLog[];
}

export default async function LogWorkoutPage({ params }: { params: Promise<{ progressLogId: string }> }) {
  const { progressLogId } = await params;
  // the (app) layout already loaded the signed-in profile; this reuses it (cached per render)
  const { supabase, user, profile } = await requireOnboardedProfile();

  const { data: progressLog } = (await supabase
    .from("progress_logs")
    .select("*, workout:workouts(id,name,description,estimated_minutes,why_note), day:user_program_days(id,title,why_note,est_minutes,note)")
    .eq("id", progressLogId)
    .eq("user_id", user.id)
    .single()) as unknown as { data: ProgressLogWithWorkout | null };

  if (!progressLog || (!progressLog.workout && !progressLog.day)) notFound();
  if (progressLog.completed_at) redirect(`/log/${progressLogId}/done`);

  const isProgramSession = !!progressLog.day && !progressLog.workout;
  const title = progressLog.workout?.name ?? progressLog.day?.title ?? "Session";
  const minutes = progressLog.workout?.estimated_minutes ?? progressLog.day?.est_minutes ?? null;
  const storedWhy = progressLog.day?.why_note ?? progressLog.workout?.why_note ?? null;

  // everything below depends only on the log, so it is read in one round instead of a chain
  const [{ data: exerciseLogs }, why, { data: exerciseRows }] = await Promise.all([
    supabase.from("exercise_logs").select("*").eq("progress_log_id", progressLogId),
    !storedWhy && progressLog.workout
      ? whyNoteFor(supabase, { override: null, workoutIds: [progressLog.workout.id], positionId: profile.position_id ?? null }).then((w) => w?.text ?? null)
      : Promise.resolve(storedWhy),
    isProgramSession
      ? supabase
          .from("user_program_day_exercises")
          .select("*, exercise:exercises(id, name, prescription_mode, required_equipment, setting, slug, exercise_tier, sub_pattern, muscle_groups)")
          .eq("program_day_id", progressLog.day!.id)
          .order("order_index")
      : supabase
          .from("workout_exercises")
          .select("*, exercise:exercises(id, name, prescription_mode, required_equipment, setting, slug, exercise_tier, sub_pattern, muscle_groups)")
          .eq("workout_id", progressLog.workout!.id)
          .order("order_index"),
  ]);
  const logs = (exerciseLogs ?? []) as SetLog[];

  // A session log holds only its own exercises. Logs from before sessions existed (setting null) hold the whole day.
  const logSession = (progressLog.setting as Session | null) ?? null;
  const sessionOf = (ex: ExerciseMeta): Session => logSession ?? (ex?.setting === "field" ? "field" : "weight_room");

  let cards: Card[] = [];
  if (isProgramSession) {
    const rows = (exerciseRows ?? []) as unknown as (Tables<"user_program_day_exercises"> & { exercise: unknown })[];
    cards = rows.map((r) => ({
      key: r.id,
      exerciseId: r.exercise_id,
      name: r.exercise_name,
      sets: r.sets,
      reps: r.reps,
      rest: r.rest_seconds,
      note: r.rx_note,
      target: r.target_weight != null ? Number(r.target_weight) : null,
      unit: r.weight_unit,
      mode: (r.exercise as unknown as ExerciseMeta)?.prescription_mode ?? null,
      load: loadKind((r.exercise as unknown as ExerciseMeta)?.prescription_mode, (r.exercise as unknown as ExerciseMeta)?.required_equipment),
      session: logSession ?? (r.setting === "field" ? "field" : r.setting === "recovery" ? "recovery" : "weight_room"),
      what: whatOf(r.exercise as unknown as ExerciseMeta),
      block: r.block ?? null,
      logs: logs.filter((l) => l.program_day_exercise_id === r.id).sort((a, b) => a.set_number - b.set_number),
    }));
  } else {
    const workoutExercises = (exerciseRows ?? []) as unknown as (Tables<"workout_exercises"> & { exercise: unknown })[];
    cards = workoutExercises.map((we) => {
      const ex = we.exercise as unknown as ExerciseMeta;
      const own = logs.filter((l) => l.workout_exercise_id === we.id).sort((a, b) => a.set_number - b.set_number);
      const firstWeight = own.find((l) => l.weight != null)?.weight;
      return {
        key: we.id,
        exerciseId: we.exercise_id,
        name: ex?.name ?? "Exercise",
        sets: we.sets,
        reps: we.reps,
        rest: we.rest_seconds,
        note: we.notes,
        target: firstWeight != null ? Number(firstWeight) : null,
        unit: own[0]?.weight_unit ?? "lb",
        mode: ex?.prescription_mode ?? null,
        load: loadKind(ex?.prescription_mode, ex?.required_equipment),
        session: sessionOf(ex),
        what: whatOf(ex),
        block: null,
        logs: own,
      };
    });
  }
  cards = cards.filter((c) => c.logs.length > 0);

  const session: Session = logSession ?? (cards.every((c) => c.session === "field") && cards.length > 0 ? "field" : "weight_room");
  const exerciseIds = cards.map((c) => c.exerciseId).filter((x): x is string => !!x);

  // "Last time" per exercise, and the fastest logged time per drill, from the athlete's own history
  const [last, { data: timed }] = await Promise.all([
    lastLogged(supabase, user.id, exerciseIds),
    session === "field" && exerciseIds.length
      ? supabase
          .from("exercise_logs")
          .select("exercise_id, result_seconds")
          .eq("user_id", user.id)
          .in("exercise_id", exerciseIds)
          .not("result_seconds", "is", null)
          .neq("progress_log_id", progressLogId)
      : Promise.resolve({ data: [] as { exercise_id: string | null; result_seconds: number | null }[] }),
  ]);
  const best = new Map<string, number>();
  {
    for (const t of timed ?? []) {
      const v = Number(t.result_seconds);
      if (t.exercise_id && (!best.has(t.exercise_id) || v < best.get(t.exercise_id)!)) best.set(t.exercise_id, v);
    }
  }
  const surface = await loadUserSurface(supabase, user.id);
  const SESSION_LABEL = sessionLabel(surface);
  const SESSION_HINT = sessionHint(surface);
  const remaining = logs.filter((l) => !l.completed).length;
  const finishLabel = session === "weight_room" ? "Finish weight room" : session === "field" ? `Finish ${surfaceWord(surface).toLowerCase()} session` : "Finish recovery";

  return (
    <RestTimerProvider openSets={cards.flatMap((c) => c.logs.filter((l) => !l.completed).map((l) => l.id))}>
    <div className="flex flex-col gap-page pb-44">
      <Breadcrumbs items={[{ label: "Today", href: isProgramSession ? "/today" : "/dashboard?view=module" }, { label: title }]} className="-mb-3" />
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground">
            <SessionIcon session={session} size={28} />
          </span>
          <div className="min-w-0">
            <p className="text-label text-primary-text">{SESSION_LABEL[session]}</p>
            <h1 className="text-title mt-1">{title}</h1>
            <TrainsLine rows={cards.map((c) => ({ block: c.block ?? "main", ...c.what }))} className="mt-1" />
            <span className="mt-2 inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
              {minutes && (
                <span className="inline-flex items-center gap-1">
                  <Clock size={13} /> ~{minutes} min
                </span>
              )}
              <span>{SESSION_HINT[session]}</span>
              {progressLog.supplemental ? <span>Extra session</span> : null}
            </span>
          </div>
        </div>
        <Link href={isProgramSession ? "/today" : "/dashboard?view=module"} className="hit-44 rounded-control p-2 text-muted transition-colors hover:text-foreground" aria-label="Cancel and go back">
          <X size={22} />
        </Link>
      </div>

      {why && (
        <Callout label="Why this matters">{why}</Callout>
      )}

      <p className="-mt-2 text-caption text-muted">
        {session === "weight_room"
          ? "Weights are filled in from your plan and your last session. Tick each set when it's done and only change a number when yours was different. Your rest clock starts when you tick."
          : session === "field"
            ? "Tick each rep as you finish it. Type your time on timed runs and Abase keeps your best. The rest clock starts when you tick."
            : "Tick each round. Nothing to enter, keep it easy."}
      </p>

      {isProgramSession && session !== "recovery" && cards.some((c) => categoryOf(c.what) !== "Mobility") && <WarmupRoutine session={session} />}

      {session !== "field" && <CompleteAllButton progressLogId={progressLog.id} remaining={remaining} />}

      <div className="flex flex-col gap-section">
            {cards.map((c) => {
              const range = parseRepRange(c.reps);
              const prev = c.exerciseId ? last.get(c.exerciseId) : undefined;
              // carries and sleds take a weight too; throws are about speed, so they don't ask for one
              const loaded = (c.load === "weight" && c.mode !== "ballistic") || c.logs.some((l) => l.weight != null);
              const ticked = c.logs.filter((l) => l.completed).length;

              if (c.session === "field") {
                const spec = fieldSpec(c.reps);
                return (
                  <FieldLogger
                    key={`${c.key}:${ticked}`}
                    name={c.name}
                    category={categoryOf(c.what)}
                    spec={spec}
                    restSeconds={c.rest}
                    how={howTo(c.what.slug)}
                    note={c.note}
                    best={c.exerciseId ? (best.get(c.exerciseId) ?? null) : null}
                    sets={c.logs.map((l) => ({ id: l.id, setNumber: l.set_number, completed: l.completed, resultSeconds: l.result_seconds != null ? Number(l.result_seconds) : null }))}
                  />
                );
              }
              if (c.session === "recovery") {
                return (
                  <RecoveryLogger
                    key={`${c.key}:${ticked}`}
                    name={c.name}
                    category={categoryOf(c.what)}
                    prescription={`${c.sets} × ${c.reps}`}
                    note={c.note}
                    sets={c.logs.map((l) => ({ id: l.id, setNumber: l.set_number, completed: l.completed }))}
                  />
                );
              }
              const sets: LoggerSet[] = c.logs.map((l, i) => ({
                id: l.id,
                setNumber: l.set_number,
                previous: prev && !range ? `${prev.weight} ${prev.unit}` : prev && prev.reps[i] != null ? `${prev.weight != null ? `${prev.weight} × ` : ""}${prev.reps[i]}` : null,
                reps: l.reps_completed ?? range?.max ?? null,
                weight: l.weight != null ? Number(l.weight) : c.target,
                completed: l.completed,
              }));
              return (
                <ExerciseLogger
                  key={`${c.key}:${ticked}`}
                  category={categoryOf(c.what)}
                  name={c.name}
                  prescription={`${c.sets} sets × ${c.reps}${c.target ? ` @ ${c.target} ${c.unit}` : ""}`}
                  note={c.note}
                  restSeconds={c.rest}
                  lastTime={
                    prev
                      ? `Last time: ${prev.weight} ${prev.unit}${range ? ` × ${prev.reps.join(", ")}` : ""}`
                      : loaded && c.target == null
                        ? (range ? "First time: pick a weight you can lift for all the reps with about 2 left in the tank. Abase remembers it and builds from there." : "First time: pick a weight you can control the whole way. Abase shows it to you next time.")
                        : null
                  }
                  countsReps={!!range}
                  showWeight={loaded}
                  unit={prev?.unit ?? c.unit}
                  sets={sets}
                />
              );
            })}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background p-card-sm safe-bottom sm:sticky sm:border-t-0 sm:bg-transparent sm:p-0">
        <div className="mx-auto max-w-5xl">
          <RestBar />
          <FinishWorkoutButton progressLogId={progressLog.id} label={finishLabel} />
        </div>
      </div>
    </div>
    </RestTimerProvider>
  );
}
