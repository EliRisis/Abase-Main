import { loadKind } from "@/lib/equipment";
import { PositionIcon } from "@/components/icons/app-icon";
import { Flag, HeartPulse, Target, TrendingUp } from "@/components/icons";
import Link from "next/link";
import { AttributeBars } from "@/components/program/attribute-bars";
import { NewBlockForm, ProgramControls } from "@/components/program/program-controls";
import { ShowMoreWeeks } from "@/components/session/show-more-weeks";
import { TrackTabs } from "@/components/session/track-tabs";
import { SessionExercises, TrainsLine, type ExerciseLine } from "@/components/session/session-exercises";
import { SessionIcon } from "@/components/session/session-ui";
import { requireOnboardedProfile } from "@/lib/auth/require-profile";
import { diffDays } from "@/lib/program/periodization";
import { isBehind, pointerOf, sessionTitle } from "@/lib/program/schedule";
import { type Session } from "@/lib/program/sessions";
import type { Track } from "@/lib/program/assembler";
import { dayTargets, loadReadyAthlete, type DayExerciseRow } from "@/lib/program/service";
import { loadUserSurface, surfaceWord } from "@/lib/program/surface";
import { ATTRIBUTES, ATTRIBUTE_LABEL, BODY_AREA_LABEL, INTENSITY_LABEL, PHASE_LABEL, SIDE_LABEL } from "@/lib/training";
import { cn } from "@/lib/utils";
import type { Json, Tables, TrainingAttribute } from "@/lib/database.types";
import { Callout } from "@/components/ui/callout";

export const metadata = { title: "Your program" };

type DayRow = Tables<"user_program_days"> & { user_program_day_exercises: DayExerciseRow[] };
interface Rationale {
  position?: string;
  effective?: Record<string, { value: number; base: number; phase: number; emphasis: number; periodization: number; plateau: number }>;
  weeks?: { week: number; mode: string; deload: boolean; note: string | null }[];
}

const asRationale = (j: Json): Rationale => (j && typeof j === "object" && !Array.isArray(j) ? (j as unknown as Rationale) : {});
export default async function ProgramPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const { supabase, user, profile } = await requireOnboardedProfile();
  // the athlete load and these two lookups are independent, so they run together
  const [athlete, { data: sportPositions }, { count: archivedCount }] = await Promise.all([
    loadReadyAthlete(supabase, user.id, profile),
    supabase.from("positions").select("id, name, slug").eq("sport_id", profile.sport_id ?? "").order("name"),
    supabase.from("user_programs").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "archived"),
  ]);
  const program = athlete?.activeProgram ?? null;
  const positions = sportPositions ?? [];
  const surface = await loadUserSurface(supabase, user.id);
  const defaults = {
    positionId: program?.position_id ?? profile.position_id,
    secondaryPositionId: program ? program.secondary_position_id : profile.secondary_position_id,
    level: program?.level ?? profile.level,
    gymDays: program?.gym_days ?? profile.gym_days,
    fieldDays: program?.field_days ?? profile.field_days,
    sessionMinutes: program?.session_minutes ?? profile.session_minutes,
    surface,
  };
  const nameOf = (id: string | null) => positions.find((p) => p.id === id)?.name ?? "your position";
  const slugOf = (id: string | null) => positions.find((p) => p.id === id)?.slug ?? null;
  const primarySlug = slugOf(defaults.positionId);
  const secondarySlug = slugOf(defaults.secondaryPositionId);
  const historyLink = (archivedCount ?? 0) > 0 && (
    <Link href="/program/history" className="text-label text-muted hover:text-foreground">
      History · {archivedCount} archived block{archivedCount === 1 ? "" : "s"} →
    </Link>
  );

  if (!athlete || !program) {
    return (
      <div className="flex flex-col gap-page">
        <div>
          <h1 className="text-display">Your Program</h1>
          <p className="mt-2 text-body text-muted">
            A plan built around what your position needs, split into the weight room, the field and recovery.
          </p>
        </div>
        <NewBlockForm positions={positions} defaults={defaults} currentPhase={profile.training_phase} current={null} />
        <Link href="/plans" className="text-label text-primary-text">
          Or browse individual modules →
        </Link>
        {historyLink}
      </div>
    );
  }

  const today = athlete.today;
  const rationale = asRationale(program.rationale);
  const cycle = program.gym_cycle;
  const weekNote = rationale.weeks?.find((w) => w.week === cycle)?.note ?? null;
  const positionName = rationale.position ?? "your position";
  const emphasisAttrs = program.emphasis_attributes as TrainingAttribute[];
  const current = { phase: program.phase, cycle };

  const controls = (
    <ProgramControls
      positions={positions}
      defaults={defaults}
      phase={program.phase}
      focus={emphasisAttrs}
      current={current}
      archivedCount={archivedCount ?? 0}
      summary={`${nameOf(defaults.positionId)}${defaults.secondaryPositionId ? ` + ${nameOf(defaults.secondaryPositionId)}` : ""} · ${PHASE_LABEL[program.phase]}${defaults.gymDays ? ` · ${defaults.gymDays} gym, ${defaults.fieldDays} ${surface} days` : ""}${defaults.sessionMinutes ? ` · ${defaults.sessionMinutes} min` : ""}`}
    />
  );

  // the current cycle of each track and everything after it
  const [{ data: blockRaw }, { data: userPlan }] = await Promise.all([
    supabase
      .from("user_program_days")
      .select("*, user_program_day_exercises(*, exercise:exercises(slug, exercise_tier, sub_pattern, muscle_groups, warmup_role, movement_pattern, prescription_mode, description, equipment, required_equipment))")
      .eq("program_id", program.id)
      .gte("week_number", Math.min(program.gym_cycle, program.field_cycle))
      .order("week_number")
      .order("day_number"),
    supabase.from("user_plans").select("id, plan:plans(name)").eq("user_id", user.id).eq("status", "active").maybeSingle(),
  ]);
  const blockDays = ((blockRaw ?? []) as unknown as DayRow[]).map((d) => ({
    ...d,
    user_program_day_exercises: [...(d.user_program_day_exercises ?? [])].sort((a, b) => a.order_index - b.order_index),
  }));
  const weekDays = blockDays.filter((d) => d.week_number === (d.setting === "field" ? program.field_cycle : program.gym_cycle));
  const legacy = weekDays.length > 0 && weekDays.some((d) => !d.template);

  const dayIds = blockDays.map((d) => d.id);
  const { data: logs } = dayIds.length
    ? await supabase.from("progress_logs").select("program_day_id, setting, completed_at").eq("user_id", user.id).in("program_day_id", dayIds)
    : { data: [] as { program_day_id: string | null; setting: Session | null; completed_at: string | null }[] };
  const dayLogs = (dayId: string) => (logs ?? []).filter((l) => l.program_day_id === dayId) as { setting: Session | null; completed_at: string | null }[];
  const trackOf = (d: DayRow): Track => (d.setting === "field" ? "field" : "weight_room");
  // done = completed in the log, or already behind the pointer; the current day also counts once marked completed
  const dayDone = (d: DayRow) => {
    const p = pointerOf(program, trackOf(d));
    const isCurrent = d.week_number === p.cycle && d.day_number === p.day;
    return isCurrent ? p.doneOn !== null : dayLogs(d.id).some((l) => l.completed_at) || isBehind(d.week_number, d.day_number, p);
  };

  // the day that is up in each track shows the same weights as Today; later days get theirs when they come up
  const upNow = blockDays.filter((d) => {
    const p = pointerOf(program, trackOf(d));
    return d.week_number === p.cycle && d.day_number === p.day;
  });
  const targetsByDay = new Map(await Promise.all(upNow.map(async (d) => [d.id, await dayTargets(supabase, user.id, d.user_program_day_exercises, today)] as const)));

  const lineFor = (r: DayExerciseRow): ExerciseLine => {
    const t = r.exercise_id ? targetsByDay.get(r.program_day_id)?.get(r.exercise_id) : undefined;
    return {
      id: r.id,
      name: r.exercise_name,
      block: r.block,
      sets: r.sets,
      reps: r.reps,
      restSeconds: r.rest_seconds,
      targetWeight: t?.weight ?? (r.target_weight != null ? Number(r.target_weight) : null),
      unit: t?.unit ?? r.weight_unit,
      note: r.rx_note,
      slug: r.exercise?.slug ?? null,
      subPattern: r.exercise?.sub_pattern ?? null,
      muscles: r.exercise?.muscle_groups ?? null,
      tier: r.exercise?.exercise_tier ?? null,
      load: loadKind(r.exercise?.prescription_mode, r.exercise?.required_equipment),
    };
  };

  const modulePlan = (userPlan?.plan as unknown as { name: string } | null) ?? null;

  const weekProfile = weekDays.length
    ? Object.fromEntries(ATTRIBUTES.map((a) => [a, weekDays.reduce((s, d) => s + (((d.attribute_profile as Record<string, number> | null)?.[a]) ?? 0), 0) / weekDays.length]))
    : {};
  const effective = rationale.effective ?? {};
  const targetDays = athlete.target ? diffDays(today, athlete.target.date) : null;
  const deloadWeek = weekDays.some((d) => d.deload);
  // Plain-language reasons for what the program changed on its own (feedback, check-ins, logged weights)
  const adjustments = ((program.adjustments ?? []) as unknown as { kind: string; message: string }[]).filter((a) => a?.message);

  const trackPanel = (track: Track) => {
    const p = pointerOf(program, track);
    const rows = blockDays.filter((d) => d.setting === track && d.week_number >= p.cycle);
    const cycles = [...new Set(rows.map((d) => d.week_number))].sort((a, b) => a - b);
    const groupLabel = (w: number) => {
      const lighter = rows.some((d) => d.week_number === w && d.deload) ? " · Lighter" : "";
      return `${w === p.cycle ? "This cycle" : w === p.cycle + 1 ? "Next cycle" : `Cycle ${w}`}${lighter}`;
    };
    const rowFor = (d: (typeof rows)[number]) => {
      const lines = d.user_program_day_exercises.map(lineFor);
      const done = dayDone(d);
      const isCurrent = d.week_number === p.cycle && d.day_number === p.day;
      return (
        <details key={d.id} className="group lip-card surface-card" open={isCurrent}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4">
            <span className="flex flex-col">
              <span className="text-heading">
                Day {d.day_number} · {sessionTitle(d.title)}
              </span>
              <span className="mt-1 text-caption text-muted">
                {isCurrent ? "Up now · " : ""}
                {INTENSITY_LABEL[d.intensity]}
                {d.est_minutes ? ` · ~${d.est_minutes} min` : ""}
                {done ? " · done" : ""}
              </span>
              <TrainsLine rows={lines} className="mt-1" />
            </span>
            <span className="flex shrink-0 items-center gap-2 text-foreground">
              {done ? (
                <span className="flex h-6 w-6 items-center justify-center rounded-control bg-primary text-primary-foreground">
                  <SessionIcon session={track} size={14} />
                </span>
              ) : (
                <SessionIcon session={track} size={18} />
              )}
            </span>
          </summary>
          <div className="flex flex-col gap-section border-t border-border p-card-sm">
            {d.note && <p className="text-caption text-muted">{d.note}</p>}
            {d.why_note && <WhyNote position={positionName} text={d.why_note} />}
            <SessionExercises session={track} lines={lines} warmup="closed" />
          </div>
        </details>
      );
    };
    const group = (w: number) => {
      const inCycle = rows.filter((d) => d.week_number === w);
      return (
        <div key={w} className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <p className="text-label text-foreground">{groupLabel(w)}</p>
            <p className="text-label text-muted">
              {inCycle.filter((d) => dayDone(d)).length} of {inCycle.length} done
            </p>
          </div>
          {inCycle.map(rowFor)}
        </div>
      );
    };

    return (
      <section className="flex flex-col gap-section" aria-label={`${track === "field" ? surfaceWord(surface) : "Gym"} days`}>
        {legacy ? null : rows.length === 0 ? (
          <p className="text-body text-muted">No {track === "field" ? surface : "gym"} days yet.</p>
        ) : (
          <ShowMoreWeeks initial={cycles.slice(0, 1).map(group)} more={cycles.slice(1).map(group)} />
        )}
      </section>
    );
  };

  const defaultTrack: Track = program.gym_done_on && !program.field_done_on ? "field" : "weight_room";

  return (
    <div className="flex flex-col gap-page">
      {welcome && (
        <Callout label="Your first program is ready">
          Built for a {positionName} in {PHASE_LABEL[program.phase].toLowerCase()}. Every area is in it. Use Adjust program to change your position, season or focus, and Coach settings to set a target date, flag anything to go easy on and add your games.
        </Callout>
      )}

      <div>
        <p className="text-label text-primary-text">
          {PHASE_LABEL[program.phase]}
        </p>
        <div className="mt-2 flex items-center gap-3">
          <h1 className="text-display">
            Cycle {cycle}
            {deloadWeek ? " · Lighter" : ""}
          </h1>
          {primarySlug && (
            <span className="flex items-center gap-1">
              <PositionIcon slug={primarySlug} name={nameOf(defaults.positionId)} size={48} className="rounded-card" />
              {secondarySlug && <PositionIcon slug={secondarySlug} name={nameOf(defaults.secondaryPositionId)} size={30} className="rounded-control" />}
            </span>
          )}
        </div>
      </div>

      {controls}

      {legacy && (
        <div className="flex flex-col gap-2 rounded-card border border-warning/60 p-card-sm">
          <p className="text-heading">This cycle was built with the older builder</p>
          <p className="text-caption text-muted">Start a new training block to get position-scored exercises, separate weight-room and field sessions, progressive targets and calendar-aware lightening. Your current program is archived, not deleted.</p>
        </div>
      )}

      {adjustments.length > 0 && (
        <section className="flex flex-col gap-2 surface-card p-card-sm" aria-label="What changed and why">
          <h2 className="text-label text-muted">What changed and why</h2>
          <ul className="flex flex-col gap-1 text-body">
            {adjustments.map((a) => (
              <li key={a.message}>{a.message}</li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-2">
        {deloadWeek && (
          <Notice icon={<TrendingUp size={15} />} tone="primary">
            Lighter cycle: easier on purpose, so your body absorbs the training before it.
          </Notice>
        )}
        {weekNote && !deloadWeek && (
          <Notice icon={<Target size={15} />} tone="primary">
            {weekNote}
          </Notice>
        )}
        {targetDays !== null && athlete.target && (
          <Notice icon={<Target size={15} />} tone="primary">
            {targetDays === 0 ? "Today is" : `${targetDays} day${targetDays === 1 ? "" : "s"} to`} {athlete.target.event || "your target date"}. Training is shaped to peak on the day.
          </Notice>
        )}
        {athlete.plateaus.map((p) => (
          <Notice key={p.slug} icon={<TrendingUp size={15} />} tone="warning">
            {p.message}
          </Notice>
        ))}
        {athlete.limitations.length > 0 && (
          <Notice icon={<HeartPulse size={15} />} tone="default">
            Going easy on: {athlete.limitations.map((l) => `${SIDE_LABEL[l.side] === "Both sides" ? "" : SIDE_LABEL[l.side].toLowerCase() + " "}${BODY_AREA_LABEL[l.area].toLowerCase()}`).join(", ")}. Exercises that load those areas are avoided or lightened.
          </Notice>
        )}
        {program.phase === "in_season" && athlete.events.length === 0 && (
          <Notice icon={<Flag size={15} />} tone="default">
            Add your games and practices and in-season sessions will lighten around them automatically.{" "}
            <Link href="/program/coach" className="font-semibold text-primary-text">
              Add them
            </Link>
          </Notice>
        )}
      </div>

      <TrackTabs surface={surface} defaultTrack={defaultTrack} field={trackPanel("field")} gym={trackPanel("weight_room")} />

      <section className="flex flex-col gap-3 surface-card p-card">
        <h2 className="text-heading">What this cycle trains</h2>
        <AttributeBars values={weekProfile} highlight={emphasisAttrs} />
        <details className="text-caption text-muted">
          <summary className="hit-44 cursor-pointer text-label text-foreground">How your cycle was built</summary>
          <p className="mt-2">
            Your needs profile starts from what a {positionName.toLowerCase()} needs, shifts for {PHASE_LABEL[program.phase].toLowerCase()}, and adds extra focus to the areas you picked. Every area stays in the plan.
          </p>
          <table className="mt-2 w-full text-left">
            <thead>
              <tr className="text-label text-muted">
                <th className="py-1">Area</th>
                <th className="py-1 text-right">Position</th>
                <th className="py-1 text-right">Phase</th>
                <th className="py-1 text-right">Focus</th>
                <th className="py-1 text-right">Goal date</th>
                <th className="py-1 text-right">Plateau</th>
                <th className="py-1 text-right">Now</th>
              </tr>
            </thead>
            <tbody>
              {ATTRIBUTES.map((a) => {
                const e = effective[a];
                if (!e) return null;
                const fmt = (n: number) => (n === 0 ? "·" : n > 0 ? `+${n}` : `${n}`);
                return (
                  <tr key={a} className="border-t border-border">
                    <td className="py-1 text-foreground">{ATTRIBUTE_LABEL[a]}</td>
                    <td className="py-1 text-right tabular-nums">{e.base}</td>
                    <td className="py-1 text-right tabular-nums">{fmt(e.phase)}</td>
                    <td className="py-1 text-right tabular-nums">{fmt(e.emphasis)}</td>
                    <td className="py-1 text-right tabular-nums">{fmt(e.periodization)}</td>
                    <td className="py-1 text-right tabular-nums">{fmt(e.plateau)}</td>
                    <td className="py-1 text-right font-semibold tabular-nums text-foreground">{e.value}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </details>
      </section>

      <div className="flex flex-col text-center">
        <Link href="/program/coach" className="flex min-h-11 items-center justify-center text-label text-primary-text">
          Coach settings: target date, go-easy flags, games &amp; practices →
        </Link>
        <Link href="/plans" className="flex min-h-11 items-center justify-center text-label text-primary-text">
          Browse modules for an extra session →
        </Link>
        {modulePlan && (
          <Link href="/dashboard?view=module" className="flex min-h-11 items-center justify-center text-label text-muted">
            Your extra module: {modulePlan.name}
          </Link>
        )}
      </div>
    </div>
  );
}

function WhyNote({ position, text }: { position: string; text: string }) {
  return (
    <Callout label={`Why this matters for ${/^[aeiou]/i.test(position) ? "an" : "a"} ${position.toLowerCase()}`}>{text}</Callout>
  );
}

function Notice({ icon, tone, children }: { icon: React.ReactNode; tone: "primary" | "warning" | "default"; children: React.ReactNode }) {
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-control border px-3 py-2 text-caption",
        tone === "primary" && "border-primary/60",
        tone === "warning" && "border-warning/60",
        tone === "default" && "border-border bg-surface",
      )}
    >
      <span className={cn("mt-1 shrink-0", tone === "warning" ? "text-warning" : "text-primary-text")}>{icon}</span>
      <span>{children}</span>
    </p>
  );
}
