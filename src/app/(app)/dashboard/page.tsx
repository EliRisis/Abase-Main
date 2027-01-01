import { loadKind } from "@/lib/equipment";
import { PositionIcon } from "@/components/icons/app-icon";
import { CheckCircle2, Flame, RecoveryIcon, Trophy, WeightRoomIcon } from "@/components/icons";
import Link from "next/link";
import { redirect } from "next/navigation";
import { startWorkoutAction } from "./actions";
import { SessionCard } from "@/components/session/session-card";
import type { ExerciseLine } from "@/components/session/session-exercises";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { assignModuleSessions, equipmentFor, groupSessions, sessionsDoneFor, type Session } from "@/lib/program/sessions";
import { loadUserSurface, sessionShort } from "@/lib/program/surface";
import { computeStreak } from "@/lib/progress-stats";
import { requireOnboardedProfile } from "@/lib/auth/require-profile";
import { cn } from "@/lib/utils";
import type { Tables, TrainingSetting } from "@/lib/database.types";
import { Callout } from "@/components/ui/callout";

export const metadata = { title: "Today's module" };

type UserPlanWithPlan = Tables<"user_plans"> & {
  plan: (Pick<Tables<"plans">, "id" | "name" | "slug" | "weeks" | "days_per_week"> & { sport: Pick<Tables<"sports">, "name"> | null }) | null;
};

type PlanWorkoutWithWorkout = Tables<"plan_workouts"> & {
  workout: Pick<Tables<"workouts">, "id" | "name" | "description" | "estimated_minutes"> | null;
};

type WorkoutExerciseWithExercise = Tables<"workout_exercises"> & {
  exercise: Pick<Tables<"exercises">, "name" | "setting" | "equipment" | "movement_pattern" | "slug" | "exercise_tier" | "sub_pattern" | "muscle_groups" | "prescription_mode" | "required_equipment"> | null;
};

type WeekLog = { plan_workout_id: string | null; setting: Session | null; completed_at: string | null };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const { supabase, user, profile } = await requireOnboardedProfile();
  const surface = await loadUserSurface(supabase, user.id);
  const SESSION_SHORT = sessionShort(surface);

  // The assembled weekly program is the default, better path once an athlete
  // has built one. Legacy single-module enrollment (below) still works for
  // anyone who hasn't, or who prefers to browse modules on their own.
  const [{ data: activeProgram }, { data: userPlan }, { data: streakLogs }] = (await Promise.all([
    supabase.from("user_programs").select("id").eq("user_id", user.id).eq("status", "active").maybeSingle(),
    supabase
      .from("user_plans")
      .select("*, plan:plans(id,name,slug,weeks,days_per_week,sport:sports(name))")
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
    supabase.from("progress_logs").select("completed_at").eq("user_id", user.id).not("completed_at", "is", null).order("completed_at", { ascending: false }).limit(200),
  ])) as unknown as [{ data: { id: string } | null }, { data: UserPlanWithPlan | null }, { data: { completed_at: string | null }[] | null }];
  // Standalone modules stay usable next to the program (`?view=module`): they are logged
  // as extra sessions and count toward readiness and history like everything else.
  if (activeProgram && view !== "module") redirect("/today");

  const streak = computeStreak((streakLogs ?? []).map((l) => l.completed_at!));

  if (!userPlan && activeProgram) {
    // Here from `?view=module` with a program already built: nothing to build, just no module running.
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-section py-20 text-center">
        <WeightRoomIcon size={56} className="text-primary-text" />
        <h1 className="text-display">No module running</h1>
        <p className="max-w-sm text-body text-muted">Pick a module from the library to add extra work on top of your program.</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild size="lg">
            <Link href="/plans">Browse modules</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/program">Back to program</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!userPlan) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-section py-20 text-center">
        <WeightRoomIcon size={56} className="text-primary-text" />
        <h1 className="text-display">{profile.display_name ? `Let's go, ${profile.display_name.split(" ")[0]}` : "Let's go"}</h1>
        <p className="max-w-sm text-body text-muted">Build a training week for your position, split into weight-room and field sessions, or pick a single module from the library.</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild size="lg">
            <Link href="/program">Build my training week</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/plans">Browse modules</Link>
          </Button>
        </div>
      </div>
    );
  }

  // A module is worked through in order: Day 1, 2, 3 ... The next one not completed is up.
  const [{ data: planWorkouts }, { data: planLogs }] = (await Promise.all([
    supabase
      .from("plan_workouts")
      .select("*, workout:workouts(id,name,description,estimated_minutes)")
      .eq("plan_id", userPlan.plan_id)
      .order("week_number")
      .order("day_number"),
    supabase.from("progress_logs").select("plan_workout_id, setting, completed_at").eq("user_plan_id", userPlan.id),
  ])) as unknown as [{ data: PlanWorkoutWithWorkout[] | null }, { data: WeekLog[] | null }];
  const completedIds = new Set((planLogs ?? []).filter((l) => l.completed_at).map((l) => l.plan_workout_id));
  const upNext = (planWorkouts ?? []).find((w) => w.workout && !completedIds.has(w.id));
  const finished = (planWorkouts ?? []).length > 0 && !upNext;

  if (finished) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-section py-20 text-center">
        <Trophy size={48} className="text-primary-text" />
        <h1 className="text-display">Module complete</h1>
        <p className="max-w-sm text-body text-muted">
          You finished all {userPlan.plan!.weeks} weeks of <strong>{userPlan.plan!.name}</strong>. Time to pick your next one.
        </p>
        <Button asChild size="lg">
          <Link href="/plans">Browse modules</Link>
        </Button>
      </div>
    );
  }

  const weekNumber = upNext?.week_number ?? 1;
  const weekWorkouts = (planWorkouts ?? []).filter((w) => w.week_number === weekNumber);
  const weekLogs = planLogs;
  const today = upNext;
  const todayDayNumber = today?.day_number ?? 1;

  const [{ data: myPosition }, { data: todayExercises }] = await Promise.all([
    profile.position_id ? supabase.from("positions").select("name, slug").eq("id", profile.position_id).maybeSingle() : Promise.resolve({ data: null }),
    today?.workout
      ? (supabase
          .from("workout_exercises")
          .select("*, exercise:exercises(name, setting, equipment, movement_pattern, slug, exercise_tier, sub_pattern, muscle_groups, prescription_mode, required_equipment)")
          .eq("workout_id", today.workout.id)
          .order("order_index") as unknown as Promise<{ data: WorkoutExerciseWithExercise[] | null }>)
      : Promise.resolve({ data: [] as WorkoutExerciseWithExercise[] }),
  ]);

  // Split the flat module workout into its weight-room / field / recovery sessions.
  const assigned = assignModuleSessions((todayExercises ?? []).map((we) => ({ we, setting: (we.exercise?.setting ?? "either") as TrainingSetting })));
  const todaySessions = groupSessions(assigned.map((a) => ({ ...a, setting: a.session })));
  const logsFor = (planWorkoutId: string) => (weekLogs ?? []).filter((l) => l.plan_workout_id === planWorkoutId);
  const todayLogs = today ? logsFor(today.id) : [];
  const todayDoneSet = sessionsDoneFor(todayLogs, todaySessions.map((s) => s.setting));
  const todayAllDone = todaySessions.length > 0 && todayDoneSet.size === todaySessions.length;
  const startInput = today?.workout ? { userPlanId: userPlan.id, planWorkoutId: today.id, workoutId: today.workout.id, weekNumber, dayNumber: todayDayNumber } : null;

  const line = (a: (typeof assigned)[number]): ExerciseLine => ({
    id: a.we.id,
    name: a.we.exercise?.name ?? "Exercise",
    block: "main",
    sets: a.we.sets,
    reps: a.we.reps,
    restSeconds: a.we.rest_seconds,
    targetWeight: null,
    unit: "lb",
    note: a.we.notes,
    slug: a.we.exercise?.slug ?? null,
    subPattern: a.we.exercise?.sub_pattern ?? null,
    muscles: a.we.exercise?.muscle_groups ?? null,
    tier: a.we.exercise?.exercise_tier ?? null,
    load: loadKind(a.we.exercise?.prescription_mode, a.we.exercise?.required_equipment),
  });

  return (
    <div className="flex flex-col gap-page">
      {activeProgram && (
        <Callout label="Extra session">
          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <span>This module is on top of your program. It still counts toward your history and readiness.</span>
            <Link href="/program" className="text-label shrink-0 text-primary-text">
              Back to program
            </Link>
          </span>
        </Callout>
      )}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-label text-primary-text">
            {userPlan.plan?.name} · Week {weekNumber} of {userPlan.plan?.weeks}
          </p>
          <h1 className="text-display mt-2">{today?.workout ? (today.title ?? today.workout.name) : "No workouts yet"}</h1>
          {myPosition && (
            <p className="mt-3 flex items-center gap-2 text-body text-muted">
              <PositionIcon slug={myPosition.slug} name={myPosition.name} size={32} className="rounded-control" /> {myPosition.name}
            </p>
          )}
        </div>
        {streak > 0 && (
          <Badge variant="primary" className="shrink-0">
            <Flame size={13} /> {streak} day{streak === 1 ? "" : "s"}
          </Badge>
        )}
      </div>

      <ol className="flex gap-1" aria-label="Days this week">
        {weekWorkouts.map((entry, i) => {
          const isUp = entry.id === today?.id;
          return (
            <li key={entry.id} aria-current={isUp ? "step" : undefined} className={cn("relative flex flex-1 flex-col items-center gap-1 rounded-control border px-1 pb-3 pt-4", isUp ? "border-foreground bg-surface-raised" : "border-border bg-surface")}>
              {isUp && <span className="absolute inset-x-0 top-0 h-[3px] bg-primary" />}
              <span className="text-label text-foreground">Day {i + 1}</span>
              {completedIds.has(entry.id) && !isUp ? <CheckCircle2 size={18} className="text-primary-text" /> : <span className={cn("h-2 w-2", isUp ? "bg-primary" : "bg-border")} />}
            </li>
          );
        })}
      </ol>

      {!today?.workout ? (
        <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-border p-10 text-center">
          <RecoveryIcon size={40} className="text-muted" />
          <p className="text-heading mt-1">Nothing in this module yet</p>
          <p className="text-body text-muted">Pick another one from the library.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-section">
          {today.workout.description && <p className="text-body text-muted">{today.workout.description}</p>}
          {todaySessions.length > 1 && (
            <p className="text-caption text-muted">
              Two separate sessions today: {todaySessions.map((s) => SESSION_SHORT[s.setting]).join(" and ")}. Do them in any order.
            </p>
          )}
          {todaySessions.map((s, i) => (
            <SessionCard
              key={s.setting}
              session={s.setting}
              lines={s.rows.map(line)}
              minutes={todaySessions.length === 1 ? today.workout!.estimated_minutes : null}
              equipment={equipmentFor(s.rows.map((r) => ({ equipment: r.we.exercise?.equipment ?? null })))}
              positionSlug={myPosition?.slug}
              surface={surface}
              position={todaySessions.length > 1 ? `${i + 1} of ${todaySessions.length}` : undefined}
              status={todayDoneSet.has(s.setting) ? "done" : todayLogs.some((l) => l.setting === s.setting || l.setting === null) ? "started" : "todo"}
              action={startInput ? startWorkoutAction.bind(null, { ...startInput, setting: s.setting }) : undefined}
              startLabel={`Start ${SESSION_SHORT[s.setting].toLowerCase()}`}
            />
          ))}
          {todayAllDone && startInput && (
            <form action={startWorkoutAction.bind(null, startInput)}>
              <SubmitButton variant="outline" className="w-full">
                Do it again
              </SubmitButton>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
