-- Generator step 6: field and court sessions get an anatomy. Every drill says what quality it trains (speed, agility, plyo, skill,
-- conditioning), plyometrics say how many ground contacts one rep costs, and every position gets more position-specific drills.
-- Additive: one column, tags on existing rows, and new scoped drills.
alter table public.exercises add column if not exists contacts_per_rep numeric not null default 1;
update public.exercises set contacts_per_rep = 6 where name = 'Hexagon Hops';
update public.exercises set contacts_per_rep = 4 where name = 'Single-Leg Hop Matrix';
update public.exercises set contacts_per_rep = 0 where name in ('Med Ball Overhead Backward Toss', 'Med Ball Step-Behind Throw');

update public.exercises set exercise_tier = 'speed' where setting = 'field' and exercise_tier is null and name in (
  '10-Yard Acceleration', '20-Yard Sprint', '40-Yard Sprint', '60-Yard Dash', 'Build-Up Sprint', 'Falling Start', 'Flying 30', 'In-and-Out Sprint',
  'Push-Up Start Sprint', 'Sprint-Float-Sprint', 'Resisted Sled Sprint', 'Hill Sprint', 'Full-Court Sprint', 'Half-Court Build-Up Sprint',
  'Half-Court Flying Sprint', 'Band-Resisted Court Sprint', 'Stair Sprint', 'Curved Sprint', 'Wicket Run');
update public.exercises set exercise_tier = 'agility' where setting = 'field' and exercise_tier is null and name in (
  '3-Cone L-Drill', '5-0-5 Turn Drill', 'Box Drill', 'Cone Shuttle (5-10-5)', 'Crossover Step and Go', 'Deceleration Stick', 'Figure-8 Run',
  'Lateral Shuffle and Sprint', 'Mirror Drill', 'Reactive Cone Sprint', 'Shuttle Run', 'T-Drill', 'W-Drill', 'Y-Drill Reaction', 'Zig-Zag Cut Drill',
  'Reaction Ball Drill', 'Wall Ball Reaction Drill');
update public.exercises set exercise_tier = 'conditioning' where exercise_tier is null and name in (
  '200-Meter Tempo Run', '300-Yard Shuttle', 'Assault Bike Intervals', 'Battle Rope Waves', 'Bear Crawl', 'Burpee', 'Broad Jump Burpee',
  'Court Change-of-Pace Laps', 'Court Repeat Sprints', 'Court Tempo Lengths', 'Court Width Gassers', 'Court Width Tempo', 'Cross-Field Tempo',
  'Easy Court Laps', 'Fartlek Run', 'Gasser Sprints', 'Half-Court Tempo Strides', 'Mountain Climber', 'Rowing Intervals', 'Shuttle Intervals 15-15',
  'Suicide Ladder Run', 'Tempo Strides', 'Zone 2 Run', '30-Meter Repeat Sprints', 'Baseline Shuttle Intervals', 'Jump Rope');
-- drills that belong to particular positions are the position-specific work
update public.exercises set exercise_tier = 'skill' where setting = 'field' and exercise_tier is null and id in (select exercise_id from public.exercise_positions);
update public.exercises set exercise_tier = 'plyo' where movement_pattern = 'plyometric' and exercise_tier is null;

-- new position-specific drills
create temporary table new_drills (name text, slug text, descr text, pos text[], spd int, agi int, coo int, tier text);
insert into new_drills values
  ('Check-and-Go Sprint', 'check-and-go-sprint', 'Sprint away from a defender, check back toward the ball for two steps, then burst again into space.', array['forward'], 8, 6, 6, 'skill'),
  ('Off-the-Shoulder Run', 'off-the-shoulder-run', 'Start behind a cone defender, curve your run off its shoulder and accelerate into the gap.', array['forward'], 7, 7, 6, 'skill'),
  ('Near-Post Run and Finish Footwork', 'near-post-run-and-finish-footwork', 'Run a diagonal into the near post, plant, and take two quick finishing steps.', array['forward'], 6, 7, 7, 'skill'),
  ('Scan-and-Turn Drill', 'scan-and-turn-drill', 'Check over each shoulder, receive on the half-turn, and spin away from pressure into a three-step burst.', array['midfielder'], 5, 7, 8, 'skill'),
  ('Receive-and-Turn Sprint', 'receive-and-turn-sprint', 'Come short, check a cone, turn on the outside foot and sprint twenty yards.', array['midfielder'], 7, 7, 6, 'skill'),
  ('Box-to-Box Repeat Runs', 'box-to-box-repeat-runs', 'Repeat runs from one penalty box to the other at a hard but repeatable pace, jogging back.', array['midfielder'], 5, 2, 2, 'conditioning'),
  ('Shadow-and-Recover Sprint', 'shadow-and-recover-sprint', 'Backpedal and shadow a partner for five yards, open the hips and recover sprint to a cone.', array['defender'], 7, 7, 6, 'skill'),
  ('Goal-Line Shuffle and Set', 'goal-line-shuffle-and-set', 'Shuffle across the goal line, stop with a split step on each cone call, and set the feet ready to react.', array['goalkeeper'], 4, 8, 8, 'skill'),
  ('Set-Position Reaction Dive', 'set-position-reaction-dive', 'From the set position, react to a visual or voice cue and dive low to the left or right onto a mat or soft ground.', array['goalkeeper'], 5, 7, 9, 'skill'),
  ('Pass-Set Kick Slide', 'pass-set-kick-slide', 'In a pass-protection stance, kick back with the outside foot and slide to a cone mirror, keeping the hands inside.', array['offensive-lineman'], 4, 7, 7, 'skill'),
  ('Fit-and-Drive Footwork', 'fit-and-drive-footwork', 'Take a short, powerful first step into a fit, then drive with short choppy steps for five yards.', array['offensive-lineman'], 5, 5, 6, 'skill'),
  ('Lateral Block Shuffle', 'lateral-block-shuffle', 'Shuffle laterally in a good stance, replace the feet, and stay square to a moving cone.', array['offensive-lineman'], 4, 8, 6, 'skill'),
  ('Release Off the Line Drill', 'release-off-the-line-drill', 'Beat a bag with a swim or a quick step release, and accelerate into a straight vertical route.', array['wide-receiver'], 8, 7, 7, 'skill'),
  ('Stem-and-Break Route', 'stem-and-break-route', 'Stem upfield at speed, sink the hips, and break sharply at the cone to the sideline.', array['wide-receiver'], 7, 9, 7, 'skill'),
  ('Comeback Route Run', 'comeback-route-run', 'Run a vertical stem, plant hard, and come back to the ball, finishing in a balanced catch position.', array['wide-receiver'], 6, 8, 7, 'skill'),
  ('Cover-First-Base Sprint', 'cover-first-base-sprint', 'From the mound, break toward first base off a ground ball cue and sprint to beat the runner to the bag.', array['pitcher'], 7, 5, 6, 'skill'),
  ('Bunt-Fielding Burst', 'bunt-fielding-burst', 'Finish your delivery, burst to a cone on either side, and set to throw as if fielding a bunt.', array['pitcher'], 6, 7, 7, 'skill'),
  ('Jab-Step Drive Start', 'jab-step-drive-start', 'In a triple-threat stance, jab one foot, then explode past a cone on the opposite side for three dribble-length steps.', array['center', 'point-guard', 'shooting-guard'], 7, 7, 7, 'skill'),
  ('Rim Run and Seal Drill', 'rim-run-and-seal-drill', 'Sprint the lane to the rim, pivot, and seal a cone defender with a wide base and a stable hold.', array['center'], 7, 5, 6, 'skill'),
  ('Change-of-Pace Drive Drill', 'change-of-pace-drive-drill', 'Slow into a hesitation, then explode to full speed past a cone, keeping the head up throughout.', array['point-guard'], 7, 7, 7, 'skill'),
  ('Curl-Cut and Catch Footwork', 'curl-cut-and-catch-footwork', 'Run off a cone screen, curl tight, land on a jump stop and square the shoulders ready to shoot.', array['shooting-guard'], 6, 8, 8, 'skill');

insert into public.exercises (name, slug, description, muscle_groups, attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility, movement_pattern, prescription_mode, min_level, setting, loaded_areas, required_equipment, exercise_tier)
select n.name, n.slug, n.descr, array['Quads', 'Glutes', 'Calves'], n.spd, 0, 3, n.agi, n.coo, case when n.tier = 'conditioning' then 8 else 3 end, 0, 'locomotion', 'drill', 'beginner', 'field', array['ankle_foot']::public.limitation_body_area[], array[]::text[], n.tier
from new_drills n
on conflict (slug) do nothing;

insert into public.exercise_positions (exercise_id, position_id)
select e.id, p.id
from new_drills n
join public.exercises e on e.slug = n.slug
join public.positions p on p.slug = any (n.pos)
on conflict do nothing;
