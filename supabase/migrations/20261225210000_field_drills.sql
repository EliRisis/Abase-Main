-- Field and court days: position drills for the positions that had too few (quarterback, midfielder, forward, outfielder) and a
-- football conditioning drill timed like real plays. Every drill can be done alone; how-to text matches src/lib/program/field.ts.
-- Adds rows, renames one drill (same slug, so logs and plans keep pointing at it) and rewrites the descriptions that assumed a partner.
insert into public.exercises (name, slug, description, muscle_groups, attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility, movement_pattern, prescription_mode, min_level, setting, loaded_areas, required_equipment, exercise_tier)
values
  ('Play Bursts', 'play-bursts', 'Explode for 10 yards like the ball was just snapped, walk back and go again after 30 seconds. That is the rhythm of a real drive.', array['Quads', 'Glutes', 'Calves'], 7, 0, 5, 2, 2, 7, 0, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array[]::text[], 'conditioning'),
  ('Rollout and Set Footwork', 'rollout-and-set-footwork', 'Take a short drop, roll out 8 to 10 yards, turn your shoulders to the target and set to throw. Switch sides.', array['Quads', 'Glutes', 'Calves'], 5, 0, 2, 7, 8, 2, 0, 'locomotion', 'drill', 'beginner', 'field', array['ankle_foot']::public.limitation_body_area[], array[]::text[], 'skill'),
  ('Climb and Escape Sprint', 'climb-and-escape-sprint', 'Drop back 5 yards, step up, pick a side late and sprint 10 yards as if the pocket broke.', array['Quads', 'Glutes', 'Calves'], 7, 0, 3, 7, 7, 3, 0, 'locomotion', 'drill', 'beginner', 'field', array['ankle_foot']::public.limitation_body_area[], array[]::text[], 'skill'),
  ('Hitch and Reset Footwork', 'hitch-and-reset-footwork', 'Take a three-step drop, hitch up, then reset your feet to a second target left or right before the throwing motion.', array['Quads', 'Glutes', 'Calves'], 3, 0, 2, 6, 8, 2, 0, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array[]::text[], 'skill'),
  ('Press and Recover Run', 'press-and-recover-run', 'Sprint 10 yards to press a cone, slow down side-on, then turn and sprint 10 yards back into position.', array['Quads', 'Glutes', 'Calves'], 7, 0, 3, 7, 6, 5, 0, 'locomotion', 'drill', 'beginner', 'field', array['ankle_foot']::public.limitation_body_area[], array[]::text[], 'skill'),
  ('Wall Pass and Go', 'wall-pass-and-go', 'Pass off a wall, bench or rebound net, take your touch past a cone and sprint 5 yards.', array['Quads', 'Glutes', 'Calves'], 5, 0, 2, 7, 8, 3, 0, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array['balls']::text[], 'skill'),
  ('Dribble and Carry Sprint', 'dribble-and-carry-sprint', 'Dribble through three cones, then push the ball ahead and carry it at full speed for 15 yards.', array['Quads', 'Glutes', 'Calves'], 7, 0, 3, 7, 8, 4, 0, 'locomotion', 'drill', 'beginner', 'field', array['ankle_foot']::public.limitation_body_area[], array['balls']::text[], 'skill'),
  ('Far-Post Arc Run', 'far-post-arc-run', 'Start central, bend your run wide behind a cone and attack the far post. Finish with a volley or header motion.', array['Quads', 'Glutes', 'Calves'], 8, 0, 4, 6, 6, 3, 0, 'locomotion', 'drill', 'beginner', 'field', array['hamstring_groin']::public.limitation_body_area[], array[]::text[], 'skill'),
  ('Back-to-Goal Spin and Finish', 'back-to-goal-spin-finish', 'Stand with your back to goal and a ball at your feet. Fake one way, roll it the other, turn and shoot.', array['Quads', 'Glutes', 'Calves'], 5, 0, 4, 7, 8, 2, 0, 'locomotion', 'drill', 'beginner', 'field', array['knee']::public.limitation_body_area[], array['balls']::text[], 'skill'),
  ('Drop-Step Fly Ball Run', 'drop-step-fly-ball-run', 'Throw the ball high behind you to one side. Drop step, run to the spot and catch it. Switch sides.', array['Quads', 'Glutes', 'Calves'], 6, 0, 3, 7, 8, 3, 0, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array['balls']::text[], 'skill'),
  ('Charge and Throw Footwork', 'charge-and-throw-footwork', 'Place a ball 15 yards ahead. Charge it, field it on your glove side, crow hop and set to throw.', array['Quads', 'Glutes', 'Calves'], 6, 0, 4, 7, 7, 3, 0, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array['balls']::text[], 'skill')
on conflict (slug) do nothing;

insert into public.exercise_positions (exercise_id, position_id)
select e.id, p.id
from (values
  ('play-bursts', 'offensive-lineman'),
  ('play-bursts', 'linebacker'),
  ('play-bursts', 'wide-receiver'),
  ('play-bursts', 'quarterback'),
  ('rollout-and-set-footwork', 'quarterback'),
  ('climb-and-escape-sprint', 'quarterback'),
  ('hitch-and-reset-footwork', 'quarterback'),
  ('press-and-recover-run', 'midfielder'),
  ('press-and-recover-run', 'forward'),
  ('wall-pass-and-go', 'midfielder'),
  ('wall-pass-and-go', 'forward'),
  ('dribble-and-carry-sprint', 'midfielder'),
  ('far-post-arc-run', 'forward'),
  ('back-to-goal-spin-finish', 'forward'),
  ('drop-step-fly-ball-run', 'outfielder'),
  ('charge-and-throw-footwork', 'outfielder')
) as s(exercise_slug, position_slug)
join public.exercises e on e.slug = s.exercise_slug
join public.positions p on p.slug = s.position_slug
on conflict do nothing;

update public.exercises set name = 'Line Sprints' where slug = 'suicide-ladder-run';

update public.exercises e set description = s.description
from (values
  ('mirror-drill', 'Two cones 5 yards apart. Shuffle between them for 10 seconds and change direction at random, as if someone is trying to lose you.'),
  ('shadow-and-recover-sprint', 'Backpedal 5 yards side-on, as if tracking a runner, then turn your hips and sprint 10 yards back toward goal. Switch sides.'),
  ('y-drill-reaction', 'Sprint 5 yards toward a cone, decide at the last step, then cut left or right and sprint 10.'),
  ('goal-line-shuffle-and-set', 'Shuffle along the goal line. Every few steps, at random, hop into your set position with hands ready.'),
  ('set-position-reaction-dive', 'From your set position, throw the ball off a wall and dive low to stop it. No wall: roll it to one side and dive onto it.'),
  ('base-path-lead-and-break', 'Take your lead and pick your own moment to go. Cross over and sprint 15 yards.'),
  ('cover-first-base-sprint', 'Finish your delivery, sprint toward the line, then curve up it and touch the bag with your right foot.'),
  ('high-ball-jump-catch', 'Throw the ball high in front of you, or off a wall. Run under it, jump and catch it with your arms straight.'),
  ('reactive-cone-sprint', 'Stand between two cones 5 yards to each side. Toss a ball up, and sprint to the cone on the side it bounces toward, then back.'),
  ('shuttle-run', 'Two cones 10 yards apart. Sprint there and back twice, touching the line each time.'),
  ('jump-rope', 'Skip on the balls of your feet with small jumps and quiet landings.'),
  ('depth-jump', 'Step off a low box, land on both feet and jump straight up as fast as you can.'),
  ('single-leg-box-jump', 'Jump off one leg onto a low box and land under control. Step down and do both legs.')
) as s(slug, description)
where e.slug = s.slug;
