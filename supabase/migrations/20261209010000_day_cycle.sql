-- Rolling day cycle: each track (gym, field) has its own Day 1..N and a pointer that moves only after the
-- athlete marks the day completed. `week_number` now means cycle number and `day_number` Day N in the track.
-- This migration only adds and loosens, so the previous app version keeps working while it is live.

alter table public.profiles
  add column if not exists gym_days smallint check (gym_days between 2 and 6),
  add column if not exists field_days smallint check (field_days between 2 and 6);

update public.profiles
  set gym_days = greatest(2, least(6, days_per_week)), field_days = greatest(2, least(3, days_per_week))
  where gym_days is null and days_per_week is not null;

alter table public.user_programs
  add column if not exists gym_days smallint check (gym_days between 2 and 6),
  add column if not exists field_days smallint check (field_days between 2 and 6),
  add column if not exists gym_cycle integer not null default 1,
  add column if not exists gym_day smallint not null default 1,
  add column if not exists gym_done_on date,
  add column if not exists field_cycle integer not null default 1,
  add column if not exists field_day smallint not null default 1,
  add column if not exists field_done_on date;

-- a program no longer ends: further cycles are appended as the athlete reaches the last one
alter table public.user_programs drop constraint if exists user_programs_weeks_check;
alter table public.user_programs add constraint user_programs_weeks_check check (weeks between 1 and 2000);
alter table public.user_program_days drop constraint if exists user_program_days_week_number_check;
alter table public.user_program_days add constraint user_program_days_week_number_check check (week_number between 1 and 2000);

-- session length is now 30, 45 or full
update public.profiles set session_minutes = null where session_minutes >= 60;

-- Replace everything from each track's position onwards (sessions with a log are kept as they are).
create or replace function public.replace_cycle_days(
  p_program_id uuid, p_gym_cycle integer, p_gym_day integer, p_field_cycle integer, p_field_day integer, p_days jsonb
)
returns integer
language plpgsql
set search_path = public
as $$
declare
  d jsonb;
  e jsonb;
  new_day uuid;
  n int := 0;
begin
  perform 1 from public.user_programs where id = p_program_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'Program not found';
  end if;
  if p_days is null or jsonb_typeof(p_days) <> 'array' then
    raise exception 'p_days must be a JSON array';
  end if;
  if jsonb_array_length(p_days) > 200 then
    raise exception 'Too many days in one program write';
  end if;

  delete from public.user_program_days x
  where x.program_id = p_program_id
    and x.user_id = auth.uid()
    and (x.week_number, x.day_number) >= (
      case when x.setting = 'field' then p_field_cycle else p_gym_cycle end,
      case when x.setting = 'field' then p_field_day else p_gym_day end)
    and not exists (select 1 from public.progress_logs l where l.program_day_id = x.id);

  for d in select * from jsonb_array_elements(p_days) loop
    continue when exists (
      select 1 from public.user_program_days x
      where x.program_id = p_program_id and x.week_number = (d->>'week_number')::int
        and x.day_number = (d->>'day_number')::int and x.setting = (d->>'setting')::public.training_setting
    );
    insert into public.user_program_days (
      program_id, user_id, week_number, day_number, category, intensity, volume_pct, title,
      template, focus, attribute_profile, patterns, why_note, note, est_minutes, deload, setting
    ) values (
      p_program_id, auth.uid(), (d->>'week_number')::int, (d->>'day_number')::int,
      (d->>'category')::public.module_category, (d->>'intensity')::public.intensity_level,
      (d->>'volume_pct')::int, d->>'title', d->>'template',
      (d->>'focus')::public.training_attribute, d->'attribute_profile',
      coalesce(array(select jsonb_array_elements_text(coalesce(d->'patterns', '[]'::jsonb)))::public.movement_pattern[], '{}'),
      nullif(d->>'why_note', ''), nullif(d->>'note', ''), nullif(d->>'est_minutes', '')::int,
      coalesce((d->>'deload')::boolean, false),
      (d->>'setting')::public.training_setting
    ) returning id into new_day;

    for e in select * from jsonb_array_elements(coalesce(d->'exercises', '[]'::jsonb)) loop
      insert into public.user_program_day_exercises (
        program_day_id, user_id, exercise_id, exercise_name, order_index, block, role,
        sets, reps, rest_seconds, target_weight, weight_unit, rx_note, setting
      ) values (
        new_day, auth.uid(), (e->>'exercise_id')::uuid, e->>'exercise_name', (e->>'order_index')::int,
        e->>'block', (e->>'role')::public.training_attribute, (e->>'sets')::int, e->>'reps',
        nullif(e->>'rest_seconds', '')::int, nullif(e->>'target_weight', '')::numeric,
        coalesce(nullif(e->>'weight_unit', ''), 'lb')::public.weight_unit, nullif(e->>'rx_note', ''),
        (d->>'setting')::public.training_setting
      );
    end loop;
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke execute on function public.replace_cycle_days(uuid, integer, integer, integer, integer, jsonb) from public, anon;
grant execute on function public.replace_cycle_days(uuid, integer, integer, integer, integer, jsonb) to authenticated;

-- More accessory work for the thin upper-body groups and a much bigger field library.
insert into public.exercises (
  name, slug, description, muscle_groups, equipment,
  attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility,
  movement_pattern, prescription_mode, loaded_areas, equipment_tier, min_level, setting
) values
  ('Dumbbell Curl', 'dumbbell-curl', 'Curl with the elbows pinned to your sides, lower slowly.', array['Biceps','Forearms'], 'Dumbbells', 0, 5, 1, 0, 2, 1, 1, 'upper_pull', 'loaded', array['elbow_wrist']::public.limitation_body_area[], 'home', 'beginner', 'weight_room'),
  ('Hammer Curl', 'hammer-curl', 'Palms face each other the whole way up and down.', array['Biceps','Forearms'], 'Dumbbells', 0, 5, 1, 0, 2, 1, 1, 'upper_pull', 'loaded', array['elbow_wrist']::public.limitation_body_area[], 'home', 'beginner', 'weight_room'),
  ('Cable Curl', 'cable-curl', 'Curl the bar to the chest without leaning back.', array['Biceps','Forearms'], 'Cable', 0, 5, 1, 0, 2, 1, 1, 'upper_pull', 'loaded', array['elbow_wrist']::public.limitation_body_area[], 'full_gym', 'beginner', 'weight_room'),
  ('Overhead Triceps Extension', 'overhead-triceps-extension', 'Lower the weight behind the head, elbows pointing up.', array['Triceps','Shoulders'], 'Dumbbells', 0, 5, 1, 0, 2, 1, 2, 'upper_push', 'loaded', array['elbow_wrist']::public.limitation_body_area[], 'home', 'beginner', 'weight_room'),
  ('Cable Triceps Pushdown', 'cable-triceps-pushdown', 'Straighten the elbows fully, upper arms stay still.', array['Triceps','Forearms'], 'Cable', 0, 5, 1, 0, 2, 1, 1, 'upper_push', 'loaded', array['elbow_wrist']::public.limitation_body_area[], 'full_gym', 'beginner', 'weight_room'),
  ('Close-Grip Push-Up', 'close-grip-push-up', 'Hands under the shoulders, elbows brush the ribs.', array['Triceps','Chest','Core'], 'Bodyweight', 0, 5, 2, 0, 3, 3, 1, 'upper_push', 'bodyweight', array['elbow_wrist']::public.limitation_body_area[], 'bodyweight', 'beginner', 'weight_room'),
  ('Dumbbell Chest Fly', 'dumbbell-chest-fly', 'Open wide with soft elbows, stop level with the bench.', array['Chest','Shoulders'], 'Dumbbells', 0, 5, 1, 0, 2, 1, 4, 'upper_push', 'loaded', array['shoulder']::public.limitation_body_area[], 'home', 'beginner', 'weight_room'),
  ('Cable Chest Fly', 'cable-chest-fly', 'Bring the hands together in front of the chest and squeeze.', array['Chest','Shoulders'], 'Cable', 0, 5, 1, 0, 3, 1, 3, 'upper_push', 'loaded', array['shoulder']::public.limitation_body_area[], 'full_gym', 'beginner', 'weight_room'),
  ('Dumbbell Floor Press', 'dumbbell-floor-press', 'Press from the floor, pausing when the arms touch down.', array['Chest','Triceps'], 'Dumbbells', 0, 6, 3, 0, 2, 1, 0, 'upper_push', 'loaded', array['elbow_wrist']::public.limitation_body_area[], 'home', 'beginner', 'weight_room'),
  ('Wide Push-Up', 'wide-push-up', 'Hands wider than the shoulders, body in one line.', array['Chest','Shoulders','Core'], 'Bodyweight', 0, 4, 2, 0, 2, 3, 1, 'upper_push', 'bodyweight', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'weight_room'),
  ('Machine Chest Press', 'machine-chest-press', 'Press with the shoulder blades back against the pad.', array['Chest','Triceps'], 'Machine', 0, 6, 3, 0, 1, 1, 0, 'upper_push', 'loaded', array[]::public.limitation_body_area[], 'full_gym', 'beginner', 'weight_room'),
  ('Dumbbell Lateral Raise', 'dumbbell-lateral-raise', 'Raise to shoulder height with a slight bend in the elbows.', array['Shoulders','Traps'], 'Dumbbells', 0, 4, 1, 0, 2, 1, 2, 'upper_push', 'loaded', array['shoulder']::public.limitation_body_area[], 'home', 'beginner', 'weight_room'),
  ('Dumbbell Shoulder Press', 'dumbbell-shoulder-press', 'Press overhead without arching the lower back.', array['Shoulders','Triceps'], 'Dumbbells', 0, 7, 3, 0, 3, 1, 2, 'upper_push', 'loaded', array['shoulder']::public.limitation_body_area[], 'home', 'beginner', 'weight_room'),
  ('Pike Push-Up', 'pike-push-up', 'Hips high, lower the head between the hands.', array['Shoulders','Triceps'], 'Bodyweight', 0, 5, 2, 0, 3, 2, 2, 'upper_push', 'bodyweight', array['shoulder']::public.limitation_body_area[], 'bodyweight', 'intermediate', 'weight_room'),
  ('Dumbbell Rear Delt Fly', 'dumbbell-rear-delt-fly', 'Hinge forward and open the arms out to the sides.', array['Rear Delts','Rhomboids'], 'Dumbbells', 0, 4, 1, 0, 2, 1, 3, 'upper_pull', 'loaded', array[]::public.limitation_body_area[], 'home', 'beginner', 'weight_room'),
  ('Lat Pulldown', 'lat-pulldown', 'Pull the bar to the collarbone, elbows driving down.', array['Lats','Biceps'], 'Cable', 0, 6, 2, 0, 2, 1, 2, 'upper_pull', 'loaded', array[]::public.limitation_body_area[], 'full_gym', 'beginner', 'weight_room'),
  ('Chest-Supported Dumbbell Row', 'chest-supported-dumbbell-row', 'Lie on an incline bench and row without lifting the chest.', array['Back','Biceps'], 'Dumbbells', 0, 7, 2, 0, 2, 1, 1, 'upper_pull', 'loaded', array[]::public.limitation_body_area[], 'home', 'beginner', 'weight_room'),
  ('Straight-Arm Pulldown', 'straight-arm-pulldown', 'Sweep the bar to the thighs with straight arms.', array['Lats','Core'], 'Cable', 0, 4, 1, 0, 3, 1, 3, 'upper_pull', 'loaded', array[]::public.limitation_body_area[], 'full_gym', 'beginner', 'weight_room'),
  ('Band Row', 'band-row', 'Anchor the band and pull the elbows past the ribs.', array['Back','Rear Delts'], 'Resistance Band', 0, 4, 1, 0, 2, 2, 2, 'upper_pull', 'bodyweight', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'weight_room'),
  ('Prone Superman Pull', 'prone-superman-pull', 'Lying face down, lift the chest and pull the elbows to the ribs.', array['Back','Rear Delts'], 'Bodyweight', 0, 3, 1, 0, 3, 1, 3, 'upper_pull', 'bodyweight', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'weight_room'),
  ('Dumbbell Shrug', 'dumbbell-shrug', 'Lift the shoulders straight up and pause.', array['Traps','Forearms'], 'Dumbbells', 0, 5, 1, 0, 1, 1, 1, 'upper_pull', 'loaded', array[]::public.limitation_body_area[], 'home', 'beginner', 'weight_room'),
  ('Lying Leg Curl', 'lying-leg-curl', 'Curl the heels toward the hips and lower slowly.', array['Hamstrings','Calves'], 'Machine', 0, 6, 1, 0, 1, 1, 1, 'hinge', 'loaded', array['knee','hamstring_groin']::public.limitation_body_area[], 'full_gym', 'beginner', 'weight_room'),
  ('Leg Extension', 'leg-extension', 'Straighten the knees fully and control the way down.', array['Quads'], 'Machine', 0, 5, 1, 0, 1, 1, 1, 'squat', 'loaded', array['knee']::public.limitation_body_area[], 'full_gym', 'beginner', 'weight_room'),
  ('B-Skip', 'b-skip', 'Skip, extend the lower leg, then paw it back under the hips.', array['Hamstrings','Hip Flexors'], 'Bodyweight', 5, 1, 2, 3, 7, 2, 3, 'locomotion', 'drill', array['hamstring_groin']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('C-Skip', 'c-skip', 'Skip with the knee circling out to open the hip.', array['Hip Flexors','Glutes'], 'Bodyweight', 3, 1, 2, 4, 7, 2, 6, 'locomotion', 'drill', array['hip']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Ankling Drill', 'ankling-drill', 'Small quick steps rolling from the forefoot, stiff ankles.', array['Calves','Achilles'], 'Bodyweight', 5, 1, 2, 2, 7, 2, 3, 'locomotion', 'drill', array['ankle_foot']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Straight-Leg Bound', 'straight-leg-bound', 'Run on near straight legs, pulling the ground under you.', array['Hamstrings','Glutes'], 'Bodyweight', 7, 3, 6, 2, 5, 3, 2, 'plyometric', 'drill', array['hamstring_groin']::public.limitation_body_area[], 'bodyweight', 'intermediate', 'field'),
  ('Falling Start', 'falling-start', 'Lean until you have to step, then drive out low.', array['Glutes','Quads','Calves'], 'Bodyweight', 8, 2, 6, 2, 5, 1, 1, 'locomotion', 'drill', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Push-Up Start Sprint', 'push-up-start-sprint', 'Pop up from the ground and accelerate hard.', array['Glutes','Quads','Chest'], 'Bodyweight', 8, 2, 6, 4, 5, 2, 1, 'locomotion', 'drill', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Hill Sprint', 'hill-sprint', 'Drive up a moderate slope with long, powerful steps.', array['Glutes','Hamstrings','Calves'], 'Hill', 8, 5, 7, 1, 3, 5, 1, 'locomotion', 'drill', array['hamstring_groin']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Build-Up Sprint', 'build-up-sprint', 'Speed up smoothly to about 90 percent by the end.', array['Hamstrings','Glutes'], 'Bodyweight', 7, 1, 4, 1, 4, 3, 2, 'locomotion', 'drill', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Sprint-Float-Sprint', 'sprint-float-sprint', 'Sprint, relax at speed, then sprint again.', array['Hamstrings','Quads'], 'Cones', 9, 2, 5, 1, 5, 3, 2, 'locomotion', 'drill', array['hamstring_groin']::public.limitation_body_area[], 'bodyweight', 'advanced', 'field'),
  ('In-and-Out Sprint', 'in-and-out-sprint', 'Alternate hard and relaxed zones without slowing much.', array['Hamstrings','Glutes'], 'Cones', 9, 2, 5, 2, 5, 3, 2, 'locomotion', 'drill', array['hamstring_groin']::public.limitation_body_area[], 'bodyweight', 'intermediate', 'field'),
  ('5-0-5 Turn Drill', '5-0-5-turn-drill', 'Sprint, plant on one foot, turn 180 and go.', array['Quads','Glutes','Adductors'], 'Cones', 6, 3, 5, 9, 5, 3, 2, 'locomotion', 'drill', array['knee','ankle_foot']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Y-Drill Reaction', 'y-drill-reaction', 'Break left or right on a late signal.', array['Quads','Glutes'], 'Cones', 6, 2, 4, 8, 8, 2, 2, 'locomotion', 'drill', array['knee']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Hexagon Hops', 'hexagon-hops', 'Hop in and out of each side of a hexagon, staying light.', array['Calves','Quads'], 'Cones', 4, 2, 5, 7, 8, 3, 2, 'plyometric', 'ballistic', array['ankle_foot']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Deceleration Stick', 'deceleration-stick', 'Sprint then stop in a low, balanced stance and hold it.', array['Quads','Glutes'], 'Cones', 3, 5, 3, 8, 6, 1, 3, 'locomotion', 'drill', array['knee']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Crossover Step and Go', 'crossover-step-and-go', 'Cross the far leg over and accelerate sideways.', array['Glutes','Adductors'], 'Bodyweight', 6, 2, 4, 8, 7, 2, 3, 'locomotion', 'drill', array['hip']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Figure-8 Run', 'figure-8-run', 'Run tight figure eights, leaning into each turn.', array['Quads','Adductors'], 'Cones', 4, 2, 3, 8, 6, 4, 2, 'locomotion', 'drill', array['ankle_foot']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Lateral Shuffle and Sprint', 'lateral-shuffle-and-sprint', 'Shuffle low, then turn the hips and sprint.', array['Glute Med','Quads'], 'Cones', 6, 2, 3, 8, 5, 4, 2, 'locomotion', 'drill', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Wall Ball Reaction Drill', 'wall-ball-reaction-drill', 'Throw to a wall and catch from unpredictable bounces.', array['Core','Shoulders'], 'Ball', 2, 1, 3, 5, 9, 2, 2, 'locomotion', 'drill', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Single-Leg Hop Matrix', 'single-leg-hop-matrix', 'Hop forward, back and sideways on one leg, sticking each landing.', array['Calves','Glute Med'], 'Bodyweight', 2, 3, 4, 6, 8, 2, 3, 'plyometric', 'ballistic', array['knee','ankle_foot']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Standing Triple Jump', 'standing-triple-jump', 'Three linked bounds from a standing start.', array['Glutes','Quads','Calves'], 'Bodyweight', 5, 4, 9, 3, 6, 1, 2, 'plyometric', 'ballistic', array['knee','ankle_foot']::public.limitation_body_area[], 'bodyweight', 'intermediate', 'field'),
  ('Vertical Pogo Series', 'vertical-pogo-series', 'Stiff, quick ankle bounces, as little ground time as possible.', array['Calves','Achilles'], 'Bodyweight', 4, 2, 7, 2, 5, 2, 1, 'plyometric', 'ballistic', array['ankle_foot']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Continuous Hurdle Hop', 'continuous-hurdle-hop', 'Jump hurdle to hurdle without pausing.', array['Quads','Glutes','Calves'], 'Hurdles', 5, 3, 8, 4, 6, 2, 2, 'plyometric', 'ballistic', array['knee','ankle_foot']::public.limitation_body_area[], 'home', 'intermediate', 'field'),
  ('Seated Box Jump', 'seated-box-jump', 'Start seated and explode onto a higher box.', array['Glutes','Quads'], 'Plyo Box', 2, 4, 8, 1, 4, 1, 2, 'plyometric', 'ballistic', array['knee']::public.limitation_body_area[], 'home', 'intermediate', 'field'),
  ('Med Ball Overhead Backward Toss', 'med-ball-overhead-backward-toss', 'Load the hips and throw the ball back overhead.', array['Glutes','Back','Shoulders'], 'Medicine Ball', 3, 4, 9, 1, 5, 1, 2, 'plyometric', 'ballistic', array['low_back']::public.limitation_body_area[], 'home', 'beginner', 'field'),
  ('Med Ball Step-Behind Throw', 'med-ball-step-behind-throw', 'Step behind and rotate hard into the throw.', array['Obliques','Glutes'], 'Medicine Ball', 3, 3, 8, 4, 7, 1, 3, 'plyometric', 'ballistic', array['low_back']::public.limitation_body_area[], 'home', 'intermediate', 'field'),
  ('Tempo Strides', 'tempo-strides', 'Relaxed strides at about 70 percent with a walk back.', array['Hamstrings','Calves'], 'Bodyweight', 5, 1, 2, 1, 3, 7, 2, 'locomotion', 'drill', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Cross-Field Tempo', 'cross-field-tempo', 'Run across the field, walk the end line, repeat.', array['Quads','Hamstrings'], 'Cones', 4, 1, 2, 2, 3, 8, 1, 'locomotion', 'interval', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Suicide Ladder Run', 'suicide-ladder-run', 'Out and back to progressively longer lines.', array['Quads','Glutes'], 'Cones', 5, 2, 3, 6, 3, 9, 1, 'locomotion', 'interval', array['knee']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Shuttle Intervals 15-15', 'shuttle-intervals-15-15', 'Fifteen seconds hard, fifteen seconds rest.', array['Quads','Calves'], 'Cones', 5, 1, 2, 5, 2, 9, 1, 'locomotion', 'interval', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Broad Jump Burpee', 'broad-jump-burpee', 'Drop for a burpee, then jump forward and repeat.', array['Full Body','Glutes'], 'Bodyweight', 2, 4, 6, 3, 4, 8, 2, 'plyometric', 'bodyweight', array['knee']::public.limitation_body_area[], 'bodyweight', 'intermediate', 'field'),
  ('Backward Run', 'backward-run', 'Run backward with short, quick steps.', array['Quads','Calves'], 'Bodyweight', 3, 2, 2, 4, 5, 5, 2, 'locomotion', 'drill', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Skips for Distance', 'skips-for-distance', 'Big skips covering as much ground as you can.', array['Glutes','Calves'], 'Bodyweight', 5, 3, 7, 3, 6, 3, 3, 'plyometric', 'drill', array['ankle_foot']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Skips for Height', 'skips-for-height', 'Drive the knee and arms to skip as high as you can.', array['Calves','Glutes'], 'Bodyweight', 3, 3, 7, 2, 6, 3, 3, 'plyometric', 'drill', array['ankle_foot']::public.limitation_body_area[], 'bodyweight', 'beginner', 'field'),
  ('Leg Swing Series', 'leg-swing-series', 'Swing front to back and side to side, building range.', array['Hip Flexors','Hamstrings'], 'Bodyweight', 1, 1, 1, 1, 3, 1, 8, 'mobility', 'mobility', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'either'),
  ('Walking Quad and Hamstring Reach', 'walking-quad-and-hamstring-reach', 'Alternate a quad pull and a toe reach while walking.', array['Quads','Hamstrings'], 'Bodyweight', 1, 1, 1, 1, 3, 2, 8, 'mobility', 'mobility', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'either'),
  ('Inchworm', 'inchworm', 'Walk the hands out to a plank and back with straight legs.', array['Hamstrings','Core','Shoulders'], 'Bodyweight', 0, 3, 1, 1, 4, 2, 8, 'mobility', 'mobility', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'either'),
  ('Lunge with Rotation', 'lunge-with-rotation', 'Step into a lunge and turn toward the front leg.', array['Hip Flexors','Obliques'], 'Bodyweight', 0, 2, 1, 1, 4, 2, 8, 'mobility', 'mobility', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'either'),
  ('Hurdle Mobility Walk', 'hurdle-mobility-walk', 'Step over and under hurdles with a tall chest.', array['Hips','Adductors'], 'Hurdles', 1, 1, 1, 2, 6, 2, 8, 'mobility', 'mobility', array['hip']::public.limitation_body_area[], 'home', 'beginner', 'either'),
  ('Frog Stretch Rockback', 'frog-stretch-rockback', 'Knees wide, rock the hips back and forward.', array['Adductors','Hips'], 'Bodyweight', 0, 1, 0, 0, 2, 0, 9, 'mobility', 'mobility', array['hip']::public.limitation_body_area[], 'bodyweight', 'beginner', 'either'),
  ('Calf and Achilles Stretch', 'calf-and-achilles-stretch', 'Straight and bent knee holds against a wall or step.', array['Calves','Achilles'], 'Bodyweight', 0, 1, 0, 0, 2, 0, 8, 'mobility', 'mobility', array[]::public.limitation_body_area[], 'bodyweight', 'beginner', 'either')
on conflict (slug) do nothing;
