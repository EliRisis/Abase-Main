-- Generator step 5: court vs field. Basketball trains on a court (28 m long), every other sport on a field.
-- Additive: sports.surface, exercises.surfaces, tags on long drills, and court / base-path versions of the drills it removes.
alter table public.sports add column if not exists surface text not null default 'field' check (surface in ('court', 'field'));
update public.sports set surface = 'court' where slug = 'basketball';

alter table public.exercises add column if not exists surfaces text[] not null default array['court', 'field']::text[];

-- drills that need more than about 28 m of straight run, or a hill, a sled track or a whole field
update public.exercises set surfaces = array['field']::text[] where name in (
  '40-Yard Sprint', '60-Yard Dash', 'Flying 30', '200-Meter Tempo Run', 'Cross-Field Tempo', '300-Yard Shuttle', 'Fartlek Run',
  'Zone 2 Run', 'Hill Sprint', 'Resisted Sled Sprint', 'Wicket Run', 'Gasser Sprints', 'Tempo Strides', 'Build-Up Sprint',
  '30-Meter Repeat Sprints', 'Sprint-Float-Sprint', 'Curved Sprint', 'Straight-Leg Bound', 'Single-Leg Bound'
);

-- court versions: same training quality, run baseline to baseline (about 28 m) or half court
insert into public.exercises (name, slug, description, muscle_groups, attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility, movement_pattern, prescription_mode, min_level, setting, loaded_areas, required_equipment, surfaces)
select v.name, v.slug, v.descr, e.muscle_groups, e.attr_speed, e.attr_strength, e.attr_power, e.attr_agility, e.attr_coordination, e.attr_conditioning, e.attr_mobility, e.movement_pattern, e.prescription_mode, e.min_level, e.setting, e.loaded_areas, e.required_equipment, v.surf
from (values
  ('40-Yard Sprint', 'Full-Court Sprint', 'full-court-sprint', 'Sprint baseline to baseline from a standing or crouched start, hitting top speed by half court. Walk back to recover.', array['court']::text[]),
  ('Flying 30', 'Half-Court Flying Sprint', 'half-court-flying-sprint', 'Build up over the first half of the court, then hold top speed through the second half. Walk back.', array['court']::text[]),
  ('200-Meter Tempo Run', 'Court Tempo Lengths', 'court-tempo-lengths', 'Run baseline to baseline at about 70 percent effort, turning smoothly at each end, for the set number of lengths.', array['court']::text[]),
  ('Cross-Field Tempo', 'Court Width Tempo', 'court-width-tempo', 'Run sideline to sideline at a smooth, controlled pace, jogging back each time.', array['court']::text[]),
  ('300-Yard Shuttle', 'Baseline Shuttle Intervals', 'baseline-shuttle-intervals', 'Sprint baseline to free-throw line and back, then to half court and back, then full court and back, with a walk-back rest.', array['court']::text[]),
  ('Fartlek Run', 'Court Change-of-Pace Laps', 'court-change-of-pace-laps', 'Jog laps around the court, sprinting the straights on a coach call or every second length, jogging the turns.', array['court']::text[]),
  ('Zone 2 Run', 'Easy Court Laps', 'easy-court-laps', 'Easy, conversational laps around the court or gym for the set time.', array['court']::text[]),
  ('Hill Sprint', 'Stair Sprint', 'stair-sprint', 'Drive up a flight of stairs or bleachers one or two steps at a time, then walk down.', array['court']::text[]),
  ('Resisted Sled Sprint', 'Band-Resisted Court Sprint', 'band-resisted-court-sprint', 'Sprint half the court against a band anchored behind you, staying low through the first steps.', array['court']::text[]),
  ('Gasser Sprints', 'Court Width Gassers', 'court-width-gassers', 'Sprint sideline to sideline and back, repeating for the set count, with a timed rest.', array['court']::text[]),
  ('Tempo Strides', 'Half-Court Tempo Strides', 'half-court-tempo-strides', 'Smooth, relaxed strides over half the court at about 70 percent speed.', array['court']::text[]),
  ('Build-Up Sprint', 'Half-Court Build-Up Sprint', 'half-court-build-up-sprint', 'Accelerate smoothly over half the court from 60 to 90 percent of top speed.', array['court']::text[]),
  ('30-Meter Repeat Sprints', 'Court Repeat Sprints', 'court-repeat-sprints', 'Repeated sprints over half to full court with a short walk-back rest.', array['court']::text[]),
  ('Straight-Leg Bound', 'Short Bound Series', 'short-bound-series', 'Straight-leg bounds over about ten metres, reaching long with each stride, then walk back.', array['court']::text[]),
  -- baseball: bases are 90 feet apart
  ('40-Yard Sprint', 'Home-to-First Sprint', 'home-to-first-sprint', 'Sprint through first base from the batter''s box or a crouched start: 90 feet at full speed.', array['field']::text[]),
  ('First-Step Steal Start', 'Base-Path Lead and Break', 'base-path-lead-and-break', 'Take a lead off the bag, read the cue, and break hard for the next base along the base path.', array['field']::text[]),
  ('Curved Sprint', 'Round-the-Bases Turn Sprint', 'round-the-bases-turn-sprint', 'Sprint a base path, cutting the corner at the bag with a wide, fast turn, from first to third.', array['field']::text[])
) as v(src, name, slug, descr, surf)
join public.exercises e on e.name = v.src
on conflict (slug) do nothing;

-- the baseball drills belong to baseball positions only
insert into public.exercise_positions (exercise_id, position_id)
select e.id, p.id
from public.exercises e
join public.positions p on true
join public.sports s on s.id = p.sport_id and s.slug = 'baseball'
where e.slug in ('home-to-first-sprint', 'base-path-lead-and-break', 'round-the-bases-turn-sprint')
on conflict do nothing;
