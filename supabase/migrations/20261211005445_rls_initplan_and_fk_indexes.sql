-- Performance pass (Dec 2026). No change to who can read or write what.
--
-- 1. RLS: `auth.uid()` written bare is re-evaluated for every row a query touches. Wrapped as
--    `(select auth.uid())` Postgres evaluates it once per statement (an InitPlan). Same predicate,
--    same result, much cheaper on large tables (Supabase advisor 0003_auth_rls_initplan).
-- 2. Covering indexes for foreign keys that had none (advisor 0001_unindexed_foreign_keys): joins
--    and ON DELETE checks on the parent table no longer scan the child table.
-- 3. Drop four indexes that are exact left-prefixes of another index on the same table, so every
--    write maintains one less b-tree. Each query they served is served by the wider index.

-- ---------------------------------------------------------------- 1. RLS initplan
alter policy exercise_logs_delete_own on public.exercise_logs
  using ((select auth.uid()) = user_id);

alter policy exercise_logs_insert_own on public.exercise_logs
  with check (((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1
   FROM public.progress_logs p
  WHERE ((p.id = exercise_logs.progress_log_id) AND (p.user_id = (select auth.uid()))))) AND ((program_day_exercise_id IS NULL) OR (EXISTS ( SELECT 1
   FROM public.user_program_day_exercises x
  WHERE ((x.id = exercise_logs.program_day_exercise_id) AND (x.user_id = (select auth.uid())))))));

alter policy exercise_logs_select_own on public.exercise_logs
  using ((select auth.uid()) = user_id);

alter policy exercise_logs_update_own on public.exercise_logs
  using ((select auth.uid()) = user_id)
  with check (((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1
   FROM public.progress_logs p
  WHERE ((p.id = exercise_logs.progress_log_id) AND (p.user_id = (select auth.uid()))))) AND ((program_day_exercise_id IS NULL) OR (EXISTS ( SELECT 1
   FROM public.user_program_day_exercises x
  WHERE ((x.id = exercise_logs.program_day_exercise_id) AND (x.user_id = (select auth.uid())))))));

alter policy metric_logs_delete_own on public.metric_logs
  using ((select auth.uid()) = user_id);

alter policy metric_logs_insert_own on public.metric_logs
  with check ((select auth.uid()) = user_id);

alter policy metric_logs_select_own on public.metric_logs
  using ((select auth.uid()) = user_id);

alter policy metric_logs_update_own on public.metric_logs
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy profiles_insert_own on public.profiles
  with check ((select auth.uid()) = id);

alter policy profiles_select_own on public.profiles
  using ((select auth.uid()) = id);

alter policy profiles_update_own on public.profiles
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

alter policy progress_logs_delete_own on public.progress_logs
  using ((select auth.uid()) = user_id);

alter policy progress_logs_insert_own on public.progress_logs
  with check (((select auth.uid()) = user_id) AND ((program_day_id IS NULL) OR (EXISTS ( SELECT 1
   FROM public.user_program_days d
  WHERE ((d.id = progress_logs.program_day_id) AND (d.user_id = (select auth.uid())))))) AND ((user_plan_id IS NULL) OR (EXISTS ( SELECT 1
   FROM public.user_plans u
  WHERE ((u.id = progress_logs.user_plan_id) AND (u.user_id = (select auth.uid())))))));

alter policy progress_logs_select_own on public.progress_logs
  using ((select auth.uid()) = user_id);

alter policy progress_logs_update_own on public.progress_logs
  using ((select auth.uid()) = user_id)
  with check (((select auth.uid()) = user_id) AND ((program_day_id IS NULL) OR (EXISTS ( SELECT 1
   FROM public.user_program_days d
  WHERE ((d.id = progress_logs.program_day_id) AND (d.user_id = (select auth.uid())))))) AND ((user_plan_id IS NULL) OR (EXISTS ( SELECT 1
   FROM public.user_plans u
  WHERE ((u.id = progress_logs.user_plan_id) AND (u.user_id = (select auth.uid())))))));

alter policy readiness_checkins_delete_own on public.readiness_checkins
  using ((select auth.uid()) = user_id);

alter policy readiness_checkins_insert_own on public.readiness_checkins
  with check ((select auth.uid()) = user_id);

alter policy readiness_checkins_select_own on public.readiness_checkins
  using ((select auth.uid()) = user_id);

alter policy readiness_checkins_update_own on public.readiness_checkins
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy user_calendar_events_delete_own on public.user_calendar_events
  using ((select auth.uid()) = user_id);

alter policy user_calendar_events_insert_own on public.user_calendar_events
  with check ((select auth.uid()) = user_id);

alter policy user_calendar_events_select_own on public.user_calendar_events
  using ((select auth.uid()) = user_id);

alter policy user_calendar_events_update_own on public.user_calendar_events
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy user_plans_delete_own on public.user_plans
  using ((select auth.uid()) = user_id);

alter policy user_plans_insert_own on public.user_plans
  with check ((select auth.uid()) = user_id);

alter policy user_plans_select_own on public.user_plans
  using ((select auth.uid()) = user_id);

alter policy user_plans_update_own on public.user_plans
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy user_program_day_exercises_delete_own on public.user_program_day_exercises
  using ((select auth.uid()) = user_id);

alter policy user_program_day_exercises_insert_own on public.user_program_day_exercises
  with check (((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1
   FROM public.user_program_days d
  WHERE ((d.id = user_program_day_exercises.program_day_id) AND (d.user_id = (select auth.uid()))))));

alter policy user_program_day_exercises_select_own on public.user_program_day_exercises
  using ((select auth.uid()) = user_id);

alter policy user_program_day_exercises_update_own on public.user_program_day_exercises
  using ((select auth.uid()) = user_id)
  with check (((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1
   FROM public.user_program_days d
  WHERE ((d.id = user_program_day_exercises.program_day_id) AND (d.user_id = (select auth.uid()))))));

alter policy user_program_days_delete_own on public.user_program_days
  using ((select auth.uid()) = user_id);

alter policy user_program_days_insert_own on public.user_program_days
  with check (((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1
   FROM public.user_programs p
  WHERE ((p.id = user_program_days.program_id) AND (p.user_id = (select auth.uid()))))));

alter policy user_program_days_select_own on public.user_program_days
  using ((select auth.uid()) = user_id);

alter policy user_program_days_update_own on public.user_program_days
  using ((select auth.uid()) = user_id)
  with check (((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1
   FROM public.user_programs p
  WHERE ((p.id = user_program_days.program_id) AND (p.user_id = (select auth.uid()))))));

alter policy user_programs_delete_own on public.user_programs
  using ((select auth.uid()) = user_id);

alter policy user_programs_insert_own on public.user_programs
  with check ((select auth.uid()) = user_id);

alter policy user_programs_select_own on public.user_programs
  using ((select auth.uid()) = user_id);

alter policy user_programs_update_own on public.user_programs
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy user_training_limitations_delete_own on public.user_training_limitations
  using ((select auth.uid()) = user_id);

alter policy user_training_limitations_insert_own on public.user_training_limitations
  with check ((select auth.uid()) = user_id);

alter policy user_training_limitations_select_own on public.user_training_limitations
  using ((select auth.uid()) = user_id);

alter policy user_training_limitations_update_own on public.user_training_limitations
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------- 2. foreign-key indexes
create index if not exists exercises_created_by_fk_idx on public.exercises (created_by);
create index if not exists workouts_created_by_fk_idx on public.workouts (created_by);
create index if not exists plans_created_by_fk_idx on public.plans (created_by);
create index if not exists profiles_sport_id_fk_idx on public.profiles (sport_id);
create index if not exists profiles_position_id_fk_idx on public.profiles (position_id);
create index if not exists profiles_secondary_position_id_fk_idx on public.profiles (secondary_position_id);
create index if not exists user_plans_plan_id_fk_idx on public.user_plans (plan_id);
create index if not exists progress_logs_plan_workout_id_fk_idx on public.progress_logs (plan_workout_id);
create index if not exists progress_logs_workout_id_fk_idx on public.progress_logs (workout_id);
create index if not exists progress_logs_plan_id_fk_idx on public.progress_logs (plan_id);
create index if not exists exercise_logs_workout_exercise_id_fk_idx on public.exercise_logs (workout_exercise_id);
create index if not exists exercise_logs_exercise_id_fk_idx on public.exercise_logs (exercise_id);
create index if not exists exercise_logs_program_day_exercise_id_fk_idx on public.exercise_logs (program_day_exercise_id);
create index if not exists user_programs_position_id_fk_idx on public.user_programs (position_id);
create index if not exists user_programs_secondary_position_id_fk_idx on public.user_programs (secondary_position_id);
create index if not exists user_program_days_plan_id_fk_idx on public.user_program_days (plan_id);
create index if not exists user_program_days_workout_id_fk_idx on public.user_program_days (workout_id);
create index if not exists user_program_day_exercises_exercise_id_fk_idx on public.user_program_day_exercises (exercise_id);
create index if not exists metric_definitions_sport_id_fk_idx on public.metric_definitions (sport_id);
create index if not exists metric_archetypes_archetype_id_fk_idx on public.metric_archetypes (archetype_id);
create index if not exists metric_logs_metric_id_fk_idx on public.metric_logs (metric_id);

-- ---------------------------------------------------------------- 3. redundant indexes
-- (user_id) is the prefix of progress_logs_completed_at_idx (user_id, completed_at)
drop index if exists public.progress_logs_user_id_idx;
-- (user_id) is the prefix of user_program_days_user_program_idx (user_id, program_id)
drop index if exists public.user_program_days_user_id_idx;
-- (program_id) is the prefix of the unique (program_id, week_number, day_number, setting)
drop index if exists public.user_program_days_program_id_idx;
-- (program_day_id) is the prefix of the unique (program_day_id, order_index)
drop index if exists public.user_program_day_exercises_day_idx;
