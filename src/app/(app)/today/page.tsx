import { loadKind } from "@/lib/equipment";
import { CheckCircle2, ChevronLeft, ChevronRight, Clock } from "@/components/icons";
import { PositionIcon } from "@/components/icons/app-icon";
import Link from "next/link";
import { redirect } from "next/navigation";
import { startProgramDayAction } from "../program/actions";
import { completeDayAction, nextDayAction, undoCompleteDayAction } from "./actions";
import { ReadinessCard } from "@/components/program/readiness-card";
import { DaySwipe } from "@/components/session/day-swipe";
import { ScrollIntoView } from "@/components/session/scroll-into-view";
import { SessionCard } from "@/components/session/session-card";
import { TrainsLine, type ExerciseLine } from "@/components/session/session-exercises";
import { TrackTabs } from "@/components/session/track-tabs";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireOnboardedProfile } from "@/lib/auth/require-profile";
import { adjustToday } from "@/lib/program/periodization";
import { daysIn, pointerOf, sessionTitle, TRACKS, type Track } from "@/lib/program/schedule";
import { equipmentFor } from "@/lib/program/sessions";
import { loadUserSurface } from "@/lib/program/surface";
import { dayTargets, loadReadyAthlete, loadRecentSessions, nearbyEvents, type DayExerciseRow } from "@/lib/program/service";
import { evaluateReadiness, patternsFromCategory } from "@/lib/readiness";
import { INTENSITY_LABEL, INTENSITY_VARIANT, PHASE_LABEL } from "@/lib/training";
import type { Tables } from "@/lib/database.types";
import { cn } from "@/lib/utils";

export const metadata = { title: "Today" };

type DayRow = Tables<"user_program_days"> & { user_program_day_exercises: DayExerciseRow[] };

const slugOfTrack = (t: Track) => (t === "field" ? "field" : "gym");
const hrefFor = (t: Track, offset: number) => (offset === 0 ? `/today?t=${slugOfTrack(t)}` : `/today?t=${slugOfTrack(t)}&d=${offset}`);

/** One day per track: the one that is up now. Arrows and swipes look at neighbouring days without moving anything. */
export default async function TodayPage({ searchParams }: { searchParams: Promise<{ t?: string; d?: string }> }) {
  const { t: trackParam, d: offsetParam } = await searchParams;
  const { supabase, user, profile } = await requireOnboardedProfile();
  const athlete = await loadReadyAthlete(supabase, user.id, profile);
  const program = athlete?.activeProgram ?? null;
  // no assembled program: Today is the module dashboard, as before
  if (!athlete || !program) redirect("/dashboard?view=module");

  const today = athlete.today;
  const surface = await loadUserSurface(supabase, user.id);
  const browsing: Track = trackParam === "gym" ? "weight_room" : "field";
  const requested = Math.trunc(Number(offsetParam)) || 0;

  // each track's days in order around its pointer, so "previous" and "next" cross cycle boundaries
  const lists = await Promise.all(
    TRACKS.map(async (track) => {
      const p = pointerOf(program, track);
      const { data } = await supabase
        .from("user_program_days")
        .select("id, week_number, day_number")
        .eq("program_id", program.id)
        .eq("setting", track)
        .gte("week_number", p.cycle - 1)
        .order("week_number")
        .order("day_number");
      const rows = data ?? [];
      const current = rows.findIndex((r) => r.week_number === p.cycle && r.day_number === p.day);
      const offset = track === browsing && current >= 0 ? Math.max(-current, Math.min(rows.length - 1 - current, requested)) : 0;
      return { track, rows, current, offset, shown: current >= 0 ? rows[current + offset] : undefined };
    }),
  );

  const ids = lists.map((l) => l.shown?.id).filter((x): x is string => !!x);
  const [{ data: dayRaw }, { data: positionRow }, { data: logs }, { data: checkin }, recent] = await Promise.all([
    supabase
      .from("user_program_days")
      .select("*, user_program_day_exercises(*, exercise:exercises(slug, exercise_tier, sub_pattern, muscle_groups, warmup_role, movement_pattern, prescription_mode, description, equipment, required_equipment))")
      .in("id", ids),
    program.position_id ? supabase.from("positions").select("name, slug").eq("id", program.position_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("progress_logs").select("program_day_id, completed_at").eq("user_id", user.id).in("program_day_id", ids),
    supabase.from("readiness_checkins").select("score").eq("user_id", user.id).eq("checkin_date", today).maybeSingle(),
    loadRecentSessions(supabase, user.id, athlete),
  ]);
  const days = ((dayRaw ?? []) as unknown as DayRow[]).map((d) => ({
    ...d,
    user_program_day_exercises: [...(d.user_program_day_exercises ?? [])].sort((a, b) => a.order_index - b.order_index),
  }));
  const targetsByDay = new Map(await Promise.all(days.map(async (d) => [d.id, await dayTargets(supabase, user.id, d.user_program_day_exercises, today)] as const)));
  // games, practices and a close target date shape whichever day is up
  const adj = adjustToday(today, athlete.events, athlete.phase, athlete.target);

  const panel = (track: Track) => {
    const list = lists.find((l) => l.track === track)!;
    const day = days.find((d) => d.id === list.shown?.id);
    if (!day) return <p className="py-6 text-center text-body text-muted">No {slugOfTrack(track)} days yet. Rebuild your program on the Program tab.</p>;

    const pointer = pointerOf(program, track);
    const count = daysIn(program, track);
    const isCurrent = list.offset === 0;
    const completed = isCurrent && pointer.doneOn !== null;
    const prev = list.current + list.offset > 0 ? hrefFor(track, list.offset - 1) : null;
    const next = list.current + list.offset < list.rows.length - 1 ? hrefFor(track, list.offset + 1) : null;
    const focus = sessionTitle(day.title);

    const targets = targetsByDay.get(day.id)!;
    const lighten = isCurrent && !completed && adj.volumeMul < 1;
    const setsFor = (r: DayExerciseRow) => (lighten && r.block !== "warmup" ? Math.max(1, Math.round(r.sets * adj.volumeMul)) : r.sets);
    const lines: ExerciseLine[] = day.user_program_day_exercises.map((r) => {
      const t = r.exercise_id ? targets.get(r.exercise_id) : undefined;
      return {
        id: r.id,
        name: r.exercise_name,
        block: r.block,
        sets: setsFor(r),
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
        loadReason: t && t.action !== "start" ? t.reason : null,
      };
    });
    const started = (logs ?? []).some((l) => l.program_day_id === day.id && !l.completed_at);
    const advisory =
      isCurrent && !completed && !started
        ? evaluateReadiness({
            today: { intensity: day.intensity, patterns: day.patterns.length ? day.patterns : patternsFromCategory(day.category) },
            recent,
            checkinScore: checkin?.score ?? null,
            events: nearbyEvents(athlete),
          })
        : null;
    const changes = day.user_program_day_exercises
      .map((r) => ({ name: r.exercise_name, t: r.exercise_id ? targets.get(r.exercise_id) : undefined }))
      .filter((x) => x.t && (x.t.action === "increase" || x.t.action === "reduce"));

    const content = (
      <div className="flex flex-col gap-section">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={INTENSITY_VARIANT[day.intensity]}>{INTENSITY_LABEL[day.intensity]}</Badge>
          {day.volume_pct < 100 && <Badge>{day.volume_pct}% volume</Badge>}
          {day.deload && <Badge variant="success">Lighter cycle</Badge>}
          {day.est_minutes && (
            <span className="inline-flex items-center gap-1 text-caption text-muted">
              <Clock size={13} /> ~{day.est_minutes} min
            </span>
          )}
        </div>
        {day.note && <p className="text-caption text-muted">{day.note}</p>}
        {lighten && <Callout label="Today is lighter">{adj.reasons.join(" ")}</Callout>}
        {day.why_note && <Callout label="Why this matters">{day.why_note}</Callout>}
        {advisory && (
          <ReadinessCard
            showCheckin={false}
            alreadyCheckedIn={null}
            advisory={{ flagged: advisory.flagged, reasons: advisory.reasons, suggestion: advisory.suggestion, includesSupplemental: advisory.includesSupplemental }}
            todayDayId={day.id}
          />
        )}
        {isCurrent && !completed && changes.length > 0 && (
          <ul className="surface-card flex flex-col gap-1 p-card-sm text-body">
            {changes.map((w) => (
              <li key={w.name}>
                <span className="font-semibold">{w.name}:</span> {w.t!.reason}
              </li>
            ))}
          </ul>
        )}
        <SessionCard
          session={track}
          lines={lines}
          minutes={day.est_minutes}
          equipment={equipmentFor(day.user_program_day_exercises.map((r) => ({ equipment: r.exercise?.equipment ?? null })))}
          positionSlug={positionRow?.slug}
          surface={surface}
          status={started ? "started" : "todo"}
          action={isCurrent && !completed ? startProgramDayAction.bind(null, day.id) : undefined}
          startLabel={started ? "Continue session" : "Start session"}
        />
        {isCurrent && !completed && (
          <form action={completeDayAction.bind(null, track)}>
            <SubmitButton size="lg" variant="outline" className="w-full">
              Workout completed
            </SubmitButton>
          </form>
        )}
      </div>
    );

    return (
      <DaySwipe prev={prev} next={next}>
        <div className="flex flex-col gap-section">
          <div className="flex items-center justify-between gap-2">
            <DayArrow href={prev} label="Previous day">
              <ChevronLeft size={18} />
            </DayArrow>
            <div className="min-w-0 text-center">
              <p className="text-label text-muted">
                Day {day.day_number} of {count}
              </p>
              <h2 className="text-title">
                {isCurrent ? "Today: " : list.offset < 0 ? "Earlier: " : "Coming up: "}
                {focus}
              </h2>
              <TrainsLine rows={lines} className="mt-1" />
            </div>
            <DayArrow href={next} label="Next day">
              <ChevronRight size={18} />
            </DayArrow>
          </div>
          {!isCurrent && (
            <Link href={hrefFor(track, 0)} scroll={false} className="flex min-h-11 items-center justify-center text-label text-primary-text">
              Preview only. Back to today
            </Link>
          )}
          {completed ? (
            <div className="relative">
              <div aria-hidden inert className="pointer-events-none max-h-[70dvh] select-none overflow-hidden blur-md">
                {content}
              </div>
              <div className="absolute inset-0 flex items-start justify-center pt-12">
                <ScrollIntoView className="h-fit w-full max-w-xs">
                  <div className="surface-card flex flex-col items-center gap-3 p-card text-center" role="status">
                    <CheckCircle2 size={40} className="text-primary-text" />
                    <p className="text-title">Workout completed</p>
                    <p className="text-body text-muted">Your next workout shows up tomorrow.</p>
                    <form action={nextDayAction.bind(null, track)} className="w-full">
                      <SubmitButton size="lg" className="w-full">
                        Go to next day
                      </SubmitButton>
                    </form>
                    <form action={undoCompleteDayAction.bind(null, track)}>
                      <SubmitButton size="sm" variant="ghost">
                        Undo
                      </SubmitButton>
                    </form>
                  </div>
                </ScrollIntoView>
              </div>
            </div>
          ) : (
            content
          )}
        </div>
      </DaySwipe>
    );
  };

  // open the gym unless the athlete is looking at the field, or only the field is still to do
  const defaultTrack: Track = trackParam === "gym" ? "weight_room" : trackParam === "field" || (program.gym_done_on && !program.field_done_on) ? "field" : "weight_room";

  return (
    <div className="flex flex-col gap-page">
      <div>
        <p className="text-label text-primary-text">{PHASE_LABEL[program.phase]}</p>
        <div className="mt-2 flex items-center gap-3">
          <h1 className="text-display">Today</h1>
          {positionRow && <PositionIcon slug={positionRow.slug} name={positionRow.name} size={48} className="rounded-card" />}
        </div>
      </div>

      <ReadinessCard alreadyCheckedIn={checkin ? { score: checkin.score } : null} advisory={null} todayDayId={null} />

      <TrackTabs surface={surface} defaultTrack={defaultTrack} field={panel("field")} gym={panel("weight_room")} />
    </div>
  );
}

function DayArrow({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  const cls = "flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-border";
  return href ? (
    <Link href={href} scroll={false} aria-label={label} className={cn(cls, "hover:bg-surface")}>
      {children}
    </Link>
  ) : (
    <span aria-hidden className={cn(cls, "opacity-30")}>
      {children}
    </span>
  );
}
