// Program lifecycle on top of Supabase: generate, rebuild around locked days, start a
// session, refresh progressive-overload targets and swap a session for a lighter one.
// Every function takes the caller's client, so RLS decides what is visible/writable and
// the same code is used by server actions and by the tests.
import type { EquipmentAccess, ExperienceLevel, Json, SessionFeedback, Tables, TrainingPhase, TrainingSetting } from "../database.types";
import { assignModuleSessions, groupSessions, sessionsDoneFor, type Session } from "./sessions";
import { aggregateProfile, ATTRIBUTES, vectorFromRow, type Attribute } from "./attributes";
import { assembleProgram, buildSingleSession, TEMPLATES, type AssembledDay, type FixedDay, type TemplateId } from "./assembler";
import { blendPositions, buildAssembleInput, loadAthlete, loadContent, loadPosition, movePointer, type AthleteState, type Client, type Content, type PositionInfo } from "./data";
import { computeAdaptations } from "./adapt";
import { loadExerciseHistory, resolveLoads, type LoadRow } from "./history";
import { parseRepRange, type LoadSuggestion } from "./overload";
import { addDays, adjustToday, diffDays, todayISO } from "./periodization";
import { clampDays, DEFAULT_FIELD_DAYS, DEFAULT_GYM_DAYS, daysIn, isBehind, nextPointer, pointerOf, TRACKS, type Track } from "./schedule";
import { patternsFromCategory, type NearbyEvent, type RecentSession } from "../readiness";

export type ServiceResult = { ok: true; programId: string; days: number; notes: string[] } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export interface GenerateOptions {
  phase?: TrainingPhase;
  emphasis?: Attribute[];
  /** Build for a different position than the profile's. */
  positionId?: string;
  /** undefined = use the profile's; null = none. */
  secondaryPositionId?: string | null;
  level?: ExperienceLevel;
  equipmentAccess?: EquipmentAccess;
  gymDays?: number;
  fieldDays?: number;
  sessionMinutes?: number;
}

async function loadBlendedPosition(supabase: Client, primaryId: string, secondaryId: string | null): Promise<PositionInfo | null> {
  const [primary, secondary] = await Promise.all([
    loadPosition(supabase, primaryId),
    secondaryId && secondaryId !== primaryId ? loadPosition(supabase, secondaryId) : Promise.resolve(null),
  ]);
  return primary ? blendPositions(primary, secondary) : null;
}

/** The constraints a stored program was built with, so re-plans and swaps keep respecting them. */
function programConstraints(prog: Tables<"user_programs">, athlete: AthleteState) {
  return {
    secondaryPositionId: prog.secondary_position_id,
    equipmentAccess: prog.equipment_access,
    days: { weight_room: prog.gym_days, field: prog.field_days },
    sessionMinutes: prog.session_minutes,
    level: prog.level ?? athlete.level,
  };
}

function adjustmentsJson(athlete: AthleteState): Json {
  const a = computeAdaptations({ feedback: athlete.feedback, checkins: athlete.checkins, today: athlete.today });
  return [
    ...(a.lighten ? [{ kind: "lighten", message: a.lighten.reason }] : []),
    ...a.notes.filter((n) => !a.lighten || n !== a.lighten.reason).map((message) => ({ kind: "progress", message })),
  ] as unknown as Json;
}

// ------------------------------------------------------------------ helpers
function dayJson(day: AssembledDay, loads: Map<string, LoadSuggestion> | null, scale = 1): Json {
  return {
    setting: day.setting,
    week_number: day.weekNumber,
    day_number: day.dayNumber,
    category: day.category,
    intensity: day.intensity,
    volume_pct: day.volumePct,
    title: day.title,
    template: day.template,
    focus: day.focus,
    attribute_profile: day.attributeProfile,
    patterns: day.patterns,
    why_note: day.why,
    note: day.note,
    est_minutes: day.estMinutes,
    deload: day.deload,
    exercises: day.exercises.map((x) => {
      const s = loads?.get(x.exerciseId);
      const w = s?.weight != null ? Math.round((s.weight * scale) / 2.5) * 2.5 : null;
      return {
        exercise_id: x.exerciseId,
        exercise_name: x.name,
        order_index: x.order,
        block: x.block,
        role: x.role,
        sets: x.sets,
        reps: x.reps,
        rest_seconds: x.restSeconds,
        target_weight: w,
        weight_unit: s?.unit ?? "lb",
        rx_note: x.rxNote,
        setting: x.setting,
      };
    }),
  } as unknown as Json;
}

function loadRowsFor(content: Content, days: AssembledDay[]): LoadRow[] {
  const byId = new Map(content.exercises.map((e) => [e.id, e]));
  const seen = new Set<string>();
  const rows: LoadRow[] = [];
  for (const d of days) {
    for (const x of d.exercises) {
      const e = byId.get(x.exerciseId);
      if (!e || seen.has(x.exerciseId)) continue;
      seen.add(x.exerciseId);
      rows.push({ exerciseId: e.id, slug: e.slug, mode: e.mode, pattern: e.pattern, sets: x.sets, reps: x.reps, loadPct: x.loadPct });
    }
  }
  return rows;
}

function rationaleOf(result: ReturnType<typeof assembleProgram>, athlete: AthleteState, position: { name: string; archetypeName: string | null }, emphasis: Attribute[]): Json {
  const first = result.summaries[0];
  return {
    engine: "smart-v2",
    position: position.name,
    archetype: position.archetypeName,
    emphasis,
    effective: first
      ? Object.fromEntries(ATTRIBUTES.map((a) => [a, { value: first.profile.values[a], ...first.profile.parts[a] }]))
      : {},
    weeks: result.summaries.map((s) => ({ week: s.week, mode: s.plan.mode, deload: s.plan.deload, sessions: s.sessions, templates: s.templates, note: s.plan.note })),
    plateaus: athlete.plateaus.map((p) => ({ slug: p.slug, attribute: p.attribute, message: p.message })),
    limitations: athlete.limitations.map((l) => l.area),
    events: athlete.events.length,
    notes: [...result.notes, ...result.summaries.flatMap((s) => s.notes)].slice(0, 24),
  } as unknown as Json;
}

/** Loading cycles already done since the last lighter one, carried into the next program. */
function deloadCarryFor(athlete: AthleteState, deloadEvery: number): number {
  const prev = athlete.activeProgram;
  if (!prev) return 0;
  return (prev.deload_carry + Math.max(0, prev.gym_cycle - 1)) % deloadEvery;
}

type Positions = { gym: { cycle: number; day: number }; field: { cycle: number; day: number } };
const START: Positions = { gym: { cycle: 1, day: 1 }, field: { cycle: 1, day: 1 } };

function writeDays(supabase: Client, programId: string, from: Positions, days: Json[]) {
  return supabase.rpc("replace_cycle_days", {
    p_program_id: programId,
    p_gym_cycle: from.gym.cycle,
    p_gym_day: from.gym.day,
    p_field_cycle: from.field.cycle,
    p_field_day: from.field.day,
    p_days: days as unknown as Json,
  });
}

// ------------------------------------------------------------------ generate
export async function generateProgram(supabase: Client, userId: string, opts: GenerateOptions = {}): Promise<ServiceResult> {
  const athlete = await loadAthlete(supabase, userId);
  if (!athlete) return fail("Profile not found.");
  if (!athlete.positionId) return fail("Set your position before building a program.");
  const primaryId = opts.positionId ?? athlete.positionId;
  const secondaryRaw = opts.secondaryPositionId === undefined ? athlete.secondaryPositionId : opts.secondaryPositionId;
  const secondaryId = secondaryRaw && secondaryRaw !== primaryId ? secondaryRaw : null;
  const [content, position] = await Promise.all([loadContent(supabase), loadBlendedPosition(supabase, primaryId, secondaryId)]);
  if (!position) return fail("Could not load your position's training profile.");
  const level = opts.level ?? athlete.level;
  const equipmentAccess = opts.equipmentAccess ?? athlete.equipmentAccess ?? "full_gym";
  const gymDays = clampDays(opts.gymDays ?? athlete.gymDays ?? DEFAULT_GYM_DAYS);
  const fieldDays = clampDays(opts.fieldDays ?? athlete.fieldDays ?? DEFAULT_FIELD_DAYS);
  // 0 means "full length"
  const sessionMinutes = (opts.sessionMinutes ?? athlete.sessionMinutes) || null;
  const phase = opts.phase ?? athlete.phase;
  const cfg = content.phaseConfigs[phase];
  if (!cfg) return fail("Training phase settings are missing.");
  const emphasis = (opts.emphasis ?? []).slice(0, 2);

  const input = buildAssembleInput(content, position, athlete, {
    phase,
    emphasis,
    startDate: athlete.today,
    secondaryPositionId: secondaryId,
    equipmentAccess,
    days: { weight_room: gymDays, field: fieldDays },
    sessionMinutes,
    level,
    deloadCarry: deloadCarryFor(athlete, cfg.deloadEvery),
  });
  const result = assembleProgram(input);
  if (result.days.length === 0) return fail("No training could be built for your position yet.");

  const loads = await resolveLoads(supabase, userId, loadRowsFor(content, result.days.filter((d) => d.weekNumber === 1)), athlete.today);

  const { data: program, error: pErr } = await supabase
    .from("user_programs")
    .insert({
      user_id: userId,
      position_id: primaryId,
      secondary_position_id: secondaryId,
      equipment_access: equipmentAccess,
      gym_days: gymDays,
      field_days: fieldDays,
      session_minutes: sessionMinutes,
      level,
      adjustments: adjustmentsJson(athlete),
      phase,
      sessions_per_week: result.sessionsPerWeek,
      emphasis_attributes: emphasis,
      status: "archived", // activated below once every day has been written
      started_on: athlete.today,
      weeks: result.weeks,
      deload_carry: input.deloadCarry ?? 0,
      target_date: athlete.target?.date ?? null,
      target_event: athlete.target?.event ?? null,
      rationale: rationaleOf(result, athlete, position, emphasis),
    })
    .select("id")
    .single();
  if (pErr || !program) return fail(pErr?.message ?? "Could not create the program.");

  const daysJson = result.days.map((d) => dayJson(d, d.weekNumber === 1 ? loads : null));
  const { error: rpcErr } = await writeDays(supabase, program.id, START, daysJson);
  if (rpcErr) {
    await supabase.from("user_programs").delete().eq("id", program.id);
    return fail(rpcErr.message);
  }

  await supabase.from("user_programs").update({ status: "archived", archived_at: new Date().toISOString() }).eq("user_id", userId).eq("status", "active");
  const { error: actErr } = await supabase.from("user_programs").update({ status: "active" }).eq("id", program.id);
  if (actErr) return fail(actErr.message);
  // Remember the answers so the build screen is prefilled next time.
  await supabase
    .from("profiles")
    .update({
      training_phase: phase,
      level,
      equipment_access: equipmentAccess,
      gym_days: gymDays,
      field_days: fieldDays,
      session_minutes: sessionMinutes,
      position_id: primaryId,
      secondary_position_id: secondaryId,
    })
    .eq("id", userId);

  return { ok: true, programId: program.id, days: result.days.length, notes: result.summaries.flatMap((s) => s.notes).slice(0, 6) };
}

/**
 * START A NEW TRAINING BLOCK: the full regeneration. If a program is running it gets archived (kept, with
 * everything logged against it), so this refuses to go ahead unless the athlete confirmed exactly that.
 */
export async function startNewBlock(supabase: Client, userId: string, opts: GenerateOptions, confirmArchive: boolean): Promise<ServiceResult> {
  const { data: running } = await supabase.from("user_programs").select("id").eq("user_id", userId).eq("status", "active").maybeSingle();
  if (running && !confirmArchive) return fail("Confirm that your current program will be archived to start a new block.");
  return generateProgram(supabase, userId, opts);
}

// ------------------------------------------------------------------ rebuild
export interface RebuildOptions {
  phase?: TrainingPhase;
  emphasis?: Attribute[];
  /** Force different exercise rotation (used when a plateau is detected). */
  variation?: number;
  /** Adjust program: change the main / second position in place. `undefined` keeps the current one. */
  positionId?: string;
  secondaryPositionId?: string | null;
  /** Adjust program: change how many days are in each cycle. `undefined` keeps the current number. */
  gymDays?: number;
  fieldDays?: number;
}

/**
 * Re-plan everything still ahead after something changed (limitation flag, target date, phase, emphasis, day
 * counts, a plateau). Days behind the pointer or already logged are kept; the rest is replaced in one go.
 */
export async function rebuildProgram(supabase: Client, userId: string, opts: RebuildOptions = {}): Promise<ServiceResult> {
  const athlete = await loadAthlete(supabase, userId);
  if (!athlete) return fail("Profile not found.");
  const prog = athlete.activeProgram;
  if (!prog) return fail("No active program to adjust.");
  const fresh = () => generateProgram(supabase, userId, { phase: opts.phase, emphasis: opts.emphasis ?? prog.emphasis_attributes, positionId: opts.positionId, secondaryPositionId: opts.secondaryPositionId, gymDays: opts.gymDays, fieldDays: opts.fieldDays });

  const { data: dayRows } = await supabase
    .from("user_program_days")
    .select("id, week_number, day_number, setting, template, intensity, patterns, user_program_day_exercises(exercise_id)")
    .eq("program_id", prog.id);
  const days = dayRows ?? [];
  // a program from before the day cycle (or the older category builder) is replaced outright
  if (!prog.gym_days || days.length === 0 || days.some((d) => !d.template)) return fresh();

  const gymDays = clampDays(opts.gymDays ?? prog.gym_days);
  const fieldDays = clampDays(opts.fieldDays ?? prog.field_days ?? DEFAULT_FIELD_DAYS);
  const countOf = (t: Track) => (t === "field" ? fieldDays : gymDays);
  // a shorter cycle pulls the pointer back onto its last day, before deciding what counts as behind it
  const gym = { ...pointerOf(prog, "weight_room") };
  const field = { ...pointerOf(prog, "field") };
  gym.day = Math.min(gym.day, gymDays);
  field.day = Math.min(field.day, fieldDays);
  const pointerFor = (t: Track) => (t === "field" ? field : gym);
  const primaryId = opts.positionId ?? prog.position_id;
  const secondaryRaw = opts.secondaryPositionId === undefined ? prog.secondary_position_id : opts.secondaryPositionId;
  const secondaryId = secondaryRaw && secondaryRaw !== primaryId ? secondaryRaw : null;
  const [content, position] = await Promise.all([
    loadContent(supabase),
    primaryId ? loadBlendedPosition(supabase, primaryId, secondaryId) : Promise.resolve(null),
  ]);
  if (!position) return fail("Could not load your position's training profile.");
  const phase = opts.phase ?? prog.phase;
  const cfg = content.phaseConfigs[phase];
  if (!cfg) return fail("Training phase settings are missing.");
  const emphasis = (opts.emphasis ?? prog.emphasis_attributes).slice(0, 2);

  const { data: logRows } = await supabase.from("progress_logs").select("program_day_id").eq("user_id", userId).in("program_day_id", days.map((d) => d.id));
  const logged = new Set((logRows ?? []).map((l) => l.program_day_id));
  const byId = new Map(content.exercises.map((e) => [e.id, e]));

  const trackOf = (setting: string): Track => (setting === "field" ? "field" : "weight_room");
  const fixed: FixedDay[] = days
    .filter((d) => d.day_number <= countOf(trackOf(d.setting)) && (logged.has(d.id) || isBehind(d.week_number, d.day_number, pointerFor(trackOf(d.setting)))))
    .map((d) => {
      const ids = (d.user_program_day_exercises ?? []).map((x) => x.exercise_id).filter((x): x is string => !!x);
      return {
        week: d.week_number,
        dayNumber: d.day_number,
        setting: d.setting === "field" ? ("field" as const) : ("weight_room" as const),
        template: d.template as TemplateId,
        intensity: d.intensity,
        exerciseIds: ids,
        heavyPatterns: d.intensity === "low" ? [] : d.patterns,
        loadedAreas: [...new Set(ids.flatMap((id) => byId.get(id)?.loadedAreas ?? []))],
      };
    });

  const input = buildAssembleInput(content, position, athlete, {
    phase,
    emphasis,
    startDate: prog.started_on,
    weeks: prog.weeks,
    deloadCarry: prog.deload_carry,
    fixed,
    variation: opts.variation,
    ...programConstraints(prog, athlete),
    secondaryPositionId: secondaryId,
    days: { weight_room: gymDays, field: fieldDays },
  });
  const result = assembleProgram(input);

  const upcoming = (d: AssembledDay) => d.weekNumber <= pointerOf(prog, d.setting).cycle + 1;
  const loads = await resolveLoads(supabase, userId, loadRowsFor(content, result.days.filter(upcoming)), athlete.today);
  const daysJson = result.days.filter((d) => !isBehind(d.weekNumber, d.dayNumber, d.setting === "field" ? field : gym)).map((d) => dayJson(d, upcoming(d) ? loads : null));

  const { error: rpcErr } = await writeDays(supabase, prog.id, { gym, field }, daysJson);
  if (rpcErr) return fail(rpcErr.message);

  const { error: upErr } = await supabase
    .from("user_programs")
    .update({
      phase,
      position_id: primaryId,
      secondary_position_id: secondaryId,
      gym_days: gymDays,
      field_days: fieldDays,
      gym_day: gym.day,
      field_day: field.day,
      sessions_per_week: result.sessionsPerWeek,
      emphasis_attributes: emphasis,
      target_date: athlete.target?.date ?? null,
      target_event: athlete.target?.event ?? null,
      adjustments: adjustmentsJson(athlete),
      rationale: rationaleOf(result, athlete, position, emphasis),
    })
    .eq("id", prog.id);
  if (upErr) return fail(upErr.message);
  const profilePatch: { training_phase?: TrainingPhase; position_id?: string | null; secondary_position_id?: string | null; gym_days?: number; field_days?: number } = {};
  if (phase !== athlete.phase) profilePatch.training_phase = phase;
  if (primaryId !== prog.position_id || secondaryId !== prog.secondary_position_id) Object.assign(profilePatch, { position_id: primaryId, secondary_position_id: secondaryId });
  if (opts.gymDays || opts.fieldDays) Object.assign(profilePatch, { gym_days: gymDays, field_days: fieldDays });
  if (Object.keys(profilePatch).length > 0) await supabase.from("profiles").update(profilePatch).eq("id", userId);

  return { ok: true, programId: prog.id, days: result.days.length, notes: result.summaries.flatMap((s) => s.notes).slice(0, 6) };
}

// ------------------------------------------------------------------ never ending
/**
 * Keep at least one whole cycle ahead of the athlete: when either track reaches the last built cycle, build the
 * next block of cycles (ending in a lighter one) after it.
 */
export async function ensureCyclesAhead(supabase: Client, userId: string, athlete: AthleteState): Promise<boolean> {
  const prog = athlete.activeProgram;
  if (!prog?.gym_days || !prog.position_id) return false;
  if (Math.max(prog.gym_cycle, prog.field_cycle) < prog.weeks) return false;
  const [content, position] = await Promise.all([loadContent(supabase), loadBlendedPosition(supabase, prog.position_id, prog.secondary_position_id)]);
  const cfg = content.phaseConfigs[prog.phase];
  if (!position || !cfg) return false;
  const input = buildAssembleInput(content, position, athlete, {
    phase: prog.phase,
    emphasis: prog.emphasis_attributes,
    startDate: athlete.today,
    weeks: cfg.deloadEvery,
    deloadCarry: (prog.deload_carry + prog.weeks) % cfg.deloadEvery,
    variation: prog.weeks,
    ...programConstraints(prog, athlete),
  });
  const result = assembleProgram(input);
  const shifted = result.days.map((d) => ({ ...d, weekNumber: d.weekNumber + prog.weeks }));
  const from = { cycle: prog.weeks + 1, day: 1 };
  const { error } = await writeDays(supabase, prog.id, { gym: from, field: from }, shifted.map((d) => dayJson(d, null)));
  if (error) return false;
  await supabase.from("user_programs").update({ weeks: prog.weeks + result.weeks }).eq("id", prog.id).eq("weeks", prog.weeks);
  return true;
}

// ------------------------------------------------------------------ completing a day
async function currentDay(supabase: Client, userId: string, track: Track) {
  const athlete = await loadAthlete(supabase, userId);
  const prog = athlete?.activeProgram;
  if (!athlete || !prog) return null;
  const p = pointerOf(prog, track);
  const { data: day } = await supabase
    .from("user_program_days")
    .select("*")
    .eq("program_id", prog.id)
    .eq("week_number", p.cycle)
    .eq("day_number", p.day)
    .eq("setting", track)
    .maybeSingle();
  return day ? { athlete, prog, pointer: p, day } : null;
}

/**
 * "Workout completed": the current day of a track is done. Anything in progress is closed; with nothing logged,
 * a session without sets is recorded so history and readiness still see it.
 */
export async function completeDay(supabase: Client, userId: string, track: Track): Promise<{ ok: true } | { ok: false; error: string }> {
  const now = await currentDay(supabase, userId, track);
  if (!now) return fail("No workout to complete.");
  if (now.pointer.doneOn) return { ok: true };
  const { data: open } = await supabase.from("progress_logs").select("id").eq("user_id", userId).eq("program_day_id", now.day.id).is("completed_at", null).limit(1);
  const stamp = new Date().toISOString();
  const { error } = open?.[0]
    ? await supabase.from("progress_logs").update({ completed_at: stamp }).eq("id", open[0].id).eq("user_id", userId)
    : await supabase.from("progress_logs").insert({
        user_id: userId,
        program_day_id: now.day.id,
        setting: track,
        week_number: now.day.week_number,
        day_number: now.day.day_number,
        category: now.day.category,
        intensity: now.day.intensity,
        volume_pct: now.day.volume_pct,
        patterns: now.day.patterns,
        attribute_profile: now.day.attribute_profile,
        supplemental: false,
        completed_at: stamp,
      });
  if (error) return fail(error.message);
  await movePointer(supabase, now.prog, track, { ...now.pointer, doneOn: now.athlete.today });
  return { ok: true };
}

/** Finishing a logged session marks the day completed too, if it was the current one. */
export async function markDayDoneForLog(supabase: Client, userId: string, progressLogId: string): Promise<void> {
  const { data: log } = await supabase.from("progress_logs").select("program_day_id, setting").eq("id", progressLogId).eq("user_id", userId).maybeSingle();
  if (!log?.program_day_id) return;
  const track: Track = log.setting === "field" ? "field" : "weight_room";
  const now = await currentDay(supabase, userId, track);
  if (now && now.day.id === log.program_day_id && !now.pointer.doneOn) await movePointer(supabase, now.prog, track, { ...now.pointer, doneOn: now.athlete.today });
}

/** Take back a mistaken "Workout completed". A session recorded without any sets is removed with it. */
export async function undoCompleteDay(supabase: Client, userId: string, track: Track): Promise<{ ok: true } | { ok: false; error: string }> {
  const now = await currentDay(supabase, userId, track);
  if (!now?.pointer.doneOn) return fail("Nothing to undo.");
  const { data: logs } = await supabase.from("progress_logs").select("id, exercise_logs(id)").eq("user_id", userId).eq("program_day_id", now.day.id).not("completed_at", "is", null).order("completed_at", { ascending: false }).limit(1);
  const last = logs?.[0] as { id: string; exercise_logs: { id: string }[] } | undefined;
  if (last) {
    const { error } = last.exercise_logs.length === 0
      ? await supabase.from("progress_logs").delete().eq("id", last.id).eq("user_id", userId)
      : await supabase.from("progress_logs").update({ completed_at: null }).eq("id", last.id).eq("user_id", userId);
    if (error) return fail(error.message);
  }
  await movePointer(supabase, now.prog, track, { ...now.pointer, doneOn: null });
  return { ok: true };
}

/** "Go to next day": only from a completed day, so a double tap can't skip one. */
export async function goToNextDay(supabase: Client, userId: string, track: Track): Promise<{ ok: true } | { ok: false; error: string }> {
  const athlete = await loadAthlete(supabase, userId);
  const prog = athlete?.activeProgram;
  if (!athlete || !prog) return fail("No active program.");
  const p = pointerOf(prog, track);
  if (!p.doneOn) return { ok: true };
  const moved = await movePointer(supabase, prog, track, nextPointer(p, daysIn(prog, track)));
  if (moved) await ensureCyclesAhead(supabase, userId, { ...athlete, activeProgram: moved });
  return { ok: true };
}

// ------------------------------------------------------------------ day targets
export interface DayExerciseRow extends Tables<"user_program_day_exercises"> {
  exercise: {
    slug: string;
    movement_pattern: string | null;
    prescription_mode: Tables<"exercises">["prescription_mode"];
    description: string | null;
    equipment: string | null;
    attr_speed: number;
    attr_strength: number;
    attr_power: number;
    attr_agility: number;
    attr_coordination: number;
    attr_conditioning: number;
    attr_mobility: number;
  } | null;
}

export async function loadDayExercises(supabase: Client, dayId: string): Promise<DayExerciseRow[]> {
  const { data } = await supabase
    .from("user_program_day_exercises")
    .select("*, exercise:exercises(slug, movement_pattern, prescription_mode, description, equipment, attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility)")
    .eq("program_day_id", dayId)
    .order("order_index");
  return (data ?? []) as unknown as DayExerciseRow[];
}

/** Current overload suggestion for each loaded exercise of a day (no writes). */
export async function dayTargets(supabase: Client, userId: string, rows: DayExerciseRow[], today: string): Promise<Map<string, LoadSuggestion>> {
  const loadRows: LoadRow[] = rows
    .filter((r) => r.exercise_id && r.exercise)
    .map((r) => ({
      exerciseId: r.exercise_id!,
      slug: r.exercise!.slug,
      mode: r.exercise!.prescription_mode,
      pattern: r.exercise!.movement_pattern as LoadRow["pattern"],
      sets: r.sets,
      reps: r.reps,
      loadPct: /(\d+)%/.exec(r.rx_note ?? "") ? Number(/(\d+)%/.exec(r.rx_note ?? "")![1]) : null,
    }));
  return resolveLoads(supabase, userId, loadRows, today);
}

/** Persist fresh targets onto a day that has not been started, so what was planned reflects the latest history. */
export async function refreshDayTargets(supabase: Client, userId: string, dayId: string, today: string): Promise<{ changed: number }> {
  const rows = await loadDayExercises(supabase, dayId);
  const targets = await dayTargets(supabase, userId, rows, today);
  let changed = 0;
  for (const r of rows) {
    if (!r.exercise_id) continue;
    const t = targets.get(r.exercise_id);
    if (!t || t.weight == null) continue;
    if (r.target_weight !== null && Number(r.target_weight) === t.weight && r.weight_unit === t.unit) continue;
    const { error } = await supabase.from("user_program_day_exercises").update({ target_weight: t.weight, weight_unit: t.unit }).eq("id", r.id);
    if (!error) changed++;
  }
  return { changed };
}

// ------------------------------------------------------------------ start a session
/**
 * Start (or resume) a program day. A day is one session in one track (gym or field), with its own
 * progress log and sets; the log records the track in `progress_logs.setting`.
 */
export async function startProgramDay(supabase: Client, userId: string, dayId: string): Promise<{ ok: true; progressLogId: string; setting: Session } | { ok: false; error: string }> {
  const { data: day } = await supabase.from("user_program_days").select("*").eq("id", dayId).eq("user_id", userId).maybeSingle();
  if (!day) return fail("Session not found.");

  const athlete = await loadAthlete(supabase, userId);
  const today = athlete?.today ?? todayISO(null);
  await refreshDayTargets(supabase, userId, dayId, today);
  const allRows = await loadDayExercises(supabase, dayId);
  const sessions = groupSessions(allRows.map((r) => ({ ...r, setting: r.setting })));
  if (sessions.length === 0) return fail("This day has no exercises.");

  const { data: logs } = await supabase.from("progress_logs").select("id, completed_at, setting").eq("user_id", userId).eq("program_day_id", dayId).order("created_at", { ascending: false });
  // a day is one session in one track: that track is the session
  const pick: Session = day.setting === "field" ? "field" : "weight_room";
  const session = sessions.find((s2) => s2.setting === pick);
  if (!session) return fail("That session isn't part of this day.");

  const existing = (logs ?? []).find((l) => !l.completed_at && (l.setting === pick || l.setting === null));
  if (existing) return { ok: true, progressLogId: existing.id, setting: pick };

  const adj = athlete ? adjustToday(athlete.today, athlete.events, athlete.phase, athlete.target) : null;
  const rows = session.rows.map((r) => (adj && adj.volumeMul < 1 && r.block !== "warmup" ? { ...r, sets: Math.max(1, Math.round(r.sets * adj.volumeMul)) } : r));
  const patterns = [...new Set(rows.map((r) => r.exercise?.movement_pattern).filter((p): p is NonNullable<typeof p> => !!p))];
  const profile = aggregateProfile(rows.filter((r) => r.exercise).map((r) => ({ attrs: vectorFromRow(r.exercise!), sets: r.sets })));

  const { data: log, error } = await supabase
    .from("progress_logs")
    .insert({
      user_id: userId,
      program_day_id: dayId,
      setting: pick,
      week_number: day.week_number,
      day_number: day.day_number,
      category: day.category,
      intensity: day.intensity,
      volume_pct: day.volume_pct,
      patterns: patterns as never,
      attribute_profile: profile as unknown as Json,
      supplemental: false,
    })
    .select("id")
    .single();
  if (error || !log) return fail(error?.message ?? "Could not start the session.");

  const setRows = rows.flatMap((r) =>
    Array.from({ length: r.sets }, (_, i) => ({
      progress_log_id: log.id,
      user_id: userId,
      program_day_exercise_id: r.id,
      exercise_id: r.exercise_id,
      set_number: i + 1,
      weight: r.target_weight,
      weight_unit: r.weight_unit,
    })),
  );
  if (setRows.length > 0) {
    const { error: setErr } = await supabase.from("exercise_logs").insert(setRows);
    if (setErr) {
      await supabase.from("progress_logs").delete().eq("id", log.id);
      return fail(setErr.message);
    }
  }
  return { ok: true, progressLogId: log.id, setting: pick };
}

export const sessionsDone = sessionsDoneFor;

// ------------------------------------------------------------------ swap
export type SwapMode = "recovery" | "lighter";

export async function swapDayToLighter(supabase: Client, userId: string, dayId: string, mode: SwapMode): Promise<{ ok: true } | { ok: false; error: string }> {
  const athlete = await loadAthlete(supabase, userId);
  const prog = athlete?.activeProgram;
  if (!athlete || !prog) return fail("No active program.");
  const { data: day } = await supabase.from("user_program_days").select("*").eq("id", dayId).eq("user_id", userId).maybeSingle();
  if (!day || day.program_id !== prog.id) return fail("Session not found.");
  if (!day.template) return fail("This session was built by an older version and can't be swapped. Rebuild your week to get adjustable sessions.");

  const [content, position] = await Promise.all([
    loadContent(supabase),
    prog.position_id ? loadBlendedPosition(supabase, prog.position_id, prog.secondary_position_id) : Promise.resolve(null),
  ]);
  if (!position) return fail("Could not load your position's training profile.");

  const { data: siblings } = await supabase
    .from("user_program_days")
    .select("id, user_program_day_exercises(exercise_id)")
    .eq("program_id", prog.id)
    .eq("week_number", day.week_number)
    .neq("id", dayId);
  const usedElsewhere = (siblings ?? []).flatMap((s) => (s.user_program_day_exercises ?? []).map((x) => x.exercise_id)).filter((x): x is string => !!x);

  const input = buildAssembleInput(content, position, athlete, {
    phase: prog.phase,
    emphasis: prog.emphasis_attributes,
    startDate: prog.started_on,
    weeks: prog.weeks,
    deloadCarry: prog.deload_carry,
    ...programConstraints(prog, athlete),
    lighten: null,
  });
  const template: TemplateId = mode === "recovery" ? "recovery" : (day.template as TemplateId);
  if (!TEMPLATES[template]) return fail("Unknown session type.");
  const lighter = mode === "recovery" || TEMPLATES[template].intensity === "low";
  const built = buildSingleSession(input, {
    week: day.week_number,
    dayNumber: day.day_number,
    template,
    track: day.setting === "field" ? "field" : "weight_room",
    intensity: lighter ? "low" : "moderate",
    volumePct: mode === "recovery" ? 70 : Math.min(day.volume_pct, 60),
    usedElsewhere,
    note: mode === "recovery" ? "Swapped to a recovery session." : "A lighter version of this session.",
  });
  const loads = mode === "lighter" ? await resolveLoads(supabase, userId, loadRowsFor(content, [built]), athlete.today) : null;
  const { error } = await supabase.rpc("replace_program_day", { p_day_id: dayId, p_day: dayJson(built, loads, 0.85) });
  return error ? fail(error.message) : { ok: true };
}

// ------------------------------------------------------------------ readiness context
/** Everything the athlete completed in the last 3 days, including standalone modules. */
export async function loadRecentSessions(supabase: Client, userId: string, athlete: Pick<AthleteState, "today" | "timezone">): Promise<RecentSession[]> {
  const since = new Date(`${addDays(athlete.today, -3)}T00:00:00Z`).toISOString();
  const { data } = await supabase
    .from("progress_logs")
    .select("completed_at, intensity, category, patterns, supplemental, workout:workouts(name)")
    .eq("user_id", userId)
    .not("completed_at", "is", null)
    .gte("completed_at", since)
    .order("completed_at", { ascending: false });
  const out: RecentSession[] = [];
  for (const l of data ?? []) {
    const doneOn = todayISO(athlete.timezone, new Date(l.completed_at!));
    const daysAgo = diffDays(doneOn, athlete.today);
    if (daysAgo < 0 || daysAgo > 3) continue;
    const workout = l.workout as unknown as { name: string } | null;
    out.push({
      daysAgo,
      intensity: l.intensity,
      patterns: l.patterns.length > 0 ? l.patterns : patternsFromCategory(l.category),
      supplemental: l.supplemental,
      title: workout?.name ?? null,
    });
  }
  return out;
}

export function nearbyEvents(athlete: Pick<AthleteState, "today" | "events">): NearbyEvent[] {
  return athlete.events
    .map((e) => ({ offset: diffDays(athlete.today, e.date), type: e.type }))
    .filter((e) => e.offset >= -1 && e.offset <= 1);
}

// ------------------------------------------------------------------ standalone modules
/**
 * Start a workout from the module library. It is logged exactly like an assembled session
 * (movement patterns, attribute profile, intensity) so readiness, history and overload all see
 * it. When the athlete also has an active assembled program it is flagged `supplemental`.
 */
export async function startModuleWorkout(
  supabase: Client,
  userId: string,
  input: { userPlanId: string; planWorkoutId: string; workoutId: string; weekNumber: number; dayNumber: number; setting?: Session },
): Promise<{ ok: true; progressLogId: string; setting: Session } | { ok: false; error: string }> {
  const [{ data: userPlan }, { data: workout }, { data: wes }, { data: activeProgram }, athlete, { data: priorLogs }] = await Promise.all([
    supabase.from("user_plans").select("plan_id, plans(category, intensity)").eq("id", input.userPlanId).eq("user_id", userId).maybeSingle(),
    supabase.from("workouts").select("intensity").eq("id", input.workoutId).maybeSingle(),
    supabase
      .from("workout_exercises")
      .select("id, exercise_id, sets, reps, exercise:exercises(slug, movement_pattern, prescription_mode, setting, attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility)")
      .eq("workout_id", input.workoutId)
      .order("order_index"),
    supabase.from("user_programs").select("id").eq("user_id", userId).eq("status", "active").maybeSingle(),
    loadAthlete(supabase, userId),
    supabase.from("progress_logs").select("id, completed_at, setting").eq("user_id", userId).eq("plan_workout_id", input.planWorkoutId),
  ]);
  if (!userPlan) return fail("You are not enrolled in that module.");
  const plan = userPlan.plans as unknown as { category: Tables<"plans">["category"]; intensity: Tables<"plans">["intensity"] } | null;

  type WeExercise = { slug: string; movement_pattern: LoadRow["pattern"]; prescription_mode: LoadRow["mode"]; setting: TrainingSetting } & Parameters<typeof vectorFromRow>[0];
  const all = (wes ?? []).map((we) => ({ we, ex: we.exercise as unknown as WeExercise | null, setting: ((we.exercise as unknown as WeExercise | null)?.setting ?? "either") as TrainingSetting }));
  const withSessions = assignModuleSessions(all);
  const present = groupSessions(withSessions.map((i) => ({ ...i, setting: i.session }))).map((g) => g.setting);
  if (present.length === 0) return fail("This workout has no exercises.");

  const done = new Set((priorLogs ?? []).filter((l) => l.completed_at).map((l) => l.setting));
  const legacyDone = done.has(null);
  const pick = input.setting ?? present.find((st) => !legacyDone && !done.has(st)) ?? present[0];
  if (!present.includes(pick)) return fail("That session isn't part of this workout.");
  const existing = (priorLogs ?? []).find((l) => !l.completed_at && (l.setting === pick || l.setting === null));
  if (existing) return { ok: true, progressLogId: existing.id, setting: pick };

  const items = withSessions.filter((i) => i.session === pick);
  const patterns = [...new Set(items.map((i) => i.ex?.movement_pattern).filter((p): p is NonNullable<typeof p> => !!p))];
  const profile = aggregateProfile(items.filter((i) => i.ex).map((i) => ({ attrs: vectorFromRow(i.ex!), sets: i.we.sets })));

  const { data: log, error } = await supabase
    .from("progress_logs")
    .insert({
      user_id: userId,
      user_plan_id: input.userPlanId,
      plan_workout_id: input.planWorkoutId,
      workout_id: input.workoutId,
      plan_id: userPlan.plan_id,
      setting: pick,
      category: plan?.category ?? null,
      intensity: workout?.intensity ?? plan?.intensity ?? null,
      week_number: input.weekNumber,
      day_number: input.dayNumber,
      patterns,
      attribute_profile: profile as unknown as Json,
      supplemental: !!activeProgram,
    })
    .select("id")
    .single();
  if (error || !log) return fail(error?.message ?? "Could not start workout.");

  const loads = await resolveLoads(
    supabase,
    userId,
    items.filter((i) => i.we.exercise_id && i.ex).map((i) => ({ exerciseId: i.we.exercise_id!, slug: i.ex!.slug, mode: i.ex!.prescription_mode, pattern: i.ex!.movement_pattern, sets: i.we.sets, reps: i.we.reps, loadPct: null })),
    athlete?.today ?? todayISO(null),
  );
  const setRows = items.flatMap(({ we }) =>
    Array.from({ length: we.sets }, (_, i) => {
      const s = we.exercise_id ? loads.get(we.exercise_id) : undefined;
      return {
        progress_log_id: log.id,
        user_id: userId,
        workout_exercise_id: we.id,
        exercise_id: we.exercise_id,
        set_number: i + 1,
        weight: s?.weight ?? null,
        weight_unit: s?.unit ?? ("lb" as const),
      };
    }),
  );
  if (setRows.length > 0) {
    const { error: setErr } = await supabase.from("exercise_logs").insert(setRows);
    if (setErr) {
      await supabase.from("progress_logs").delete().eq("id", log.id);
      return fail(setErr.message);
    }
  }
  return { ok: true, progressLogId: log.id, setting: pick };
}

/** The sessions a module workout is made of, in order (used by the dashboard and module pages). */
export async function moduleWorkoutSessions(supabase: Client, workoutId: string): Promise<Session[]> {
  const { data } = await supabase.from("workout_exercises").select("order_index, exercise:exercises(setting)").eq("workout_id", workoutId).order("order_index");
  const items = (data ?? []).map((r) => ({ setting: ((r.exercise as unknown as { setting: TrainingSetting } | null)?.setting ?? "either") as TrainingSetting }));
  return groupSessions(assignModuleSessions(items).map((i) => ({ setting: i.session }))).map((g) => g.setting);
}

// ------------------------------------------------------------------ plateau response
/**
 * After a metric is logged (or removed): if the set of plateaued metrics changed since the
 * active program was built, re-plan so the affected area gets extra emphasis and new exercises.
 */
export async function replanIfPlateauChanged(supabase: Client, userId: string): Promise<{ rebuilt: boolean }> {
  const athlete = await loadAthlete(supabase, userId);
  const prog = athlete?.activeProgram;
  if (!athlete || !prog) return { rebuilt: false };
  const rationale = (prog.rationale ?? {}) as { plateaus?: { slug: string }[] };
  const before = (rationale.plateaus ?? []).map((p) => p.slug).sort().join(",");
  const now = athlete.plateaus.map((p) => p.slug).sort().join(",");
  if (before === now) return { rebuilt: false };
  const result = await rebuildProgram(supabase, userId);
  return { rebuilt: result.ok };
}

// ------------------------------------------------------------------ feedback loop
/** Record the one-tap "too easy / just right / too hard" after a finished session, then adapt. */
export async function submitSessionFeedback(
  supabase: Client,
  userId: string,
  progressLogId: string,
  value: SessionFeedback,
): Promise<{ ok: true; adapted: string[] } | { ok: false; error: string }> {
  const { data: log } = await supabase.from("progress_logs").select("id, completed_at").eq("id", progressLogId).eq("user_id", userId).maybeSingle();
  if (!log) return fail("Session not found.");
  if (!log.completed_at) return fail("Finish the session before rating it.");
  const { error } = await supabase
    .from("progress_logs")
    .update({ feedback: value, feedback_at: new Date().toISOString() })
    .eq("id", progressLogId)
    .eq("user_id", userId);
  if (error) return fail(error.message);

  const athlete = await loadAthlete(supabase, userId);
  const prog = athlete?.activeProgram;
  const adapted: string[] = [];
  if (athlete && prog) {
    const now = computeAdaptations({ feedback: athlete.feedback, checkins: athlete.checkins, today: athlete.today });
    const before = ((prog.adjustments ?? []) as unknown as { kind: string; message: string }[]).find((a) => a.kind === "lighten")?.message ?? null;
    if ((now.lighten?.reason ?? null) !== before) {
      const r = await rebuildProgram(supabase, userId);
      if (r.ok && now.lighten) adapted.push(now.lighten.reason);
    } else {
      await supabase.from("user_programs").update({ adjustments: adjustmentsJson(athlete) }).eq("id", prog.id);
    }
    // upcoming weights reflect the rating straight away
    const latest = athlete.activeProgram ?? prog;
    for (const track of TRACKS) {
      const p = pointerOf(latest, track);
      const { data: upcoming } = await supabase.from("user_program_days").select("id").eq("program_id", latest.id).eq("setting", track).eq("week_number", p.cycle).gte("day_number", p.day);
      for (const d of upcoming ?? []) await refreshDayTargets(supabase, userId, d.id, athlete.today);
    }
  }
  return { ok: true, adapted };
}

// ------------------------------------------------------------------ one-tap logging
/**
 * "Completed as prescribed": every set not yet ticked off is filled with its prefilled numbers
 * (or the prescription: top of the rep range, target weight) and marked done. Sets the athlete
 * already changed keep their numbers, so manual entry is only needed where it differs.
 */
export async function completeAsPrescribed(
  supabase: Client,
  userId: string,
  progressLogId: string,
  only?: { programDayExerciseId?: string; workoutExerciseId?: string },
): Promise<{ ok: true; updated: number } | { ok: false; error: string }> {
  const { data: log } = await supabase.from("progress_logs").select("id, completed_at").eq("id", progressLogId).eq("user_id", userId).maybeSingle();
  if (!log) return fail("Session not found.");
  if (log.completed_at) return fail("This session is already finished.");
  const { data: sets } = await supabase.from("exercise_logs").select("*").eq("progress_log_id", progressLogId).eq("user_id", userId);
  const pdeIds = [...new Set((sets ?? []).map((x) => x.program_day_exercise_id).filter((x): x is string => !!x))];
  const weIds = [...new Set((sets ?? []).map((x) => x.workout_exercise_id).filter((x): x is string => !!x))];
  const [{ data: pde }, { data: we }] = await Promise.all([
    pdeIds.length ? supabase.from("user_program_day_exercises").select("id, reps, target_weight").in("id", pdeIds) : Promise.resolve({ data: [] as { id: string; reps: string; target_weight: number | null }[] }),
    weIds.length ? supabase.from("workout_exercises").select("id, reps").in("id", weIds) : Promise.resolve({ data: [] as { id: string; reps: string }[] }),
  ]);
  const pdeMap = new Map((pde ?? []).map((r) => [r.id, r]));
  const weMap = new Map((we ?? []).map((r) => [r.id, r]));
  let updated = 0;
  for (const st of sets ?? []) {
    if (st.completed) continue;
    if (only?.programDayExerciseId && st.program_day_exercise_id !== only.programDayExerciseId) continue;
    if (only?.workoutExerciseId && st.workout_exercise_id !== only.workoutExerciseId) continue;
    const p = st.program_day_exercise_id ? pdeMap.get(st.program_day_exercise_id) : null;
    const w = st.workout_exercise_id ? weMap.get(st.workout_exercise_id) : null;
    const repsText = p?.reps ?? w?.reps ?? "";
    const reps = st.reps_completed ?? parseRepRange(repsText)?.max ?? null;
    const weight = st.weight ?? (p?.target_weight != null ? Number(p.target_weight) : null);
    const { error } = await supabase.from("exercise_logs").update({ reps_completed: reps, weight, completed: true }).eq("id", st.id).eq("user_id", userId);
    if (!error) updated++;
  }
  return { ok: true, updated };
}

/** Last logged top weight x reps per exercise (to prefill and to show "last time"). */
export async function lastLogged(supabase: Client, userId: string, exerciseIds: string[]): Promise<Map<string, { weight: number; reps: number[]; unit: string }>> {
  const hist = await loadExerciseHistory(supabase, userId, exerciseIds);
  const out = new Map<string, { weight: number; reps: number[]; unit: string }>();
  for (const [id, sessions] of hist) {
    const s = sessions[0];
    const done = s?.sets.filter((x) => x.completed && x.weight) ?? [];
    if (!s || done.length === 0) continue;
    const top = Math.max(...done.map((x) => x.weight as number));
    out.set(id, { weight: top, reps: done.filter((x) => x.weight === top).map((x) => x.reps ?? 0), unit: s.unit });
  }
  return out;
}

// ------------------------------------------------------------------ page entry
/**
 * The athlete as Today and Program need them: a program from before the day cycle is rebuilt into it (the old one
 * is archived with its logs), and there is always a cycle built ahead.
 */
export async function loadReadyAthlete(supabase: Client, userId: string): Promise<AthleteState | null> {
  const athlete = await loadAthlete(supabase, userId);
  const prog = athlete?.activeProgram;
  if (!athlete || !prog) return athlete;
  if (!prog.gym_days) {
    const built = await generateProgram(supabase, userId, {
      phase: prog.phase,
      emphasis: prog.emphasis_attributes,
      positionId: prog.position_id ?? undefined,
      secondaryPositionId: prog.secondary_position_id,
    });
    return built.ok ? loadAthlete(supabase, userId) : athlete;
  }
  return (await ensureCyclesAhead(supabase, userId, athlete)) ? loadAthlete(supabase, userId) : athlete;
}
