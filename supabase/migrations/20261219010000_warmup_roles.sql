-- Generator step 3: RAMP warm-ups (Raise, Activate, Mobilize, Potentiate). Every warm-up exercise now says which part it
-- plays, so a session can be assembled part by part. Additive: one new column, tags on existing rows, new warm-up exercises.

alter table public.exercises add column if not exists warmup_role text;

insert into public.exercises (name, slug, description, muscle_groups, attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility, movement_pattern, prescription_mode, min_level, setting, loaded_areas, required_equipment, exercise_tier, warmup_role)
values
  ('Easy Cardio Raise', 'easy-cardio-raise', 'Five minutes of easy bike, rower or jog until you are warm and breathing a little harder than rest.', array['Cardio'], 0, 0, 0, 0, 0, 2, 0, 'locomotion', 'steady', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'raise'),
  ('Jump Rope Raise', 'jump-rope-raise', 'Three to five minutes of easy skipping, light on the feet, until you are warm.', array['Calves', 'Cardio'], 0, 0, 0, 0, 2, 2, 0, 'locomotion', 'steady', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array['jump_rope'], 'warmup', 'raise'),
  ('Air Bike Raise', 'air-bike-raise', 'Five easy minutes on the air bike or rower, building from very easy to a light sweat.', array['Cardio'], 0, 0, 0, 0, 0, 2, 0, 'locomotion', 'steady', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array['cardio'], 'warmup', 'raise'),
  ('Glute Bridge Activation', 'glute-bridge-activation', 'On your back, feet flat, press the hips up and squeeze the glutes for a one-second hold at the top.', array['Glutes', 'Hamstrings'], 0, 1, 0, 0, 1, 0, 0, 'hinge', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'activate_lower'),
  ('Mini-Band Lateral Walk', 'mini-band-lateral-walk', 'Band above the knees, slight squat, step sideways keeping the knees pushed out.', array['Glute Med', 'Glutes'], 0, 1, 0, 0, 1, 0, 0, 'single_leg', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array['bands'], 'warmup', 'activate_lower'),
  ('Air Squat Prep', 'air-squat-prep', 'Slow bodyweight squats with a pause at the bottom, chest tall, knees tracking over the toes.', array['Quads', 'Glutes'], 0, 1, 0, 0, 1, 0, 1, 'squat', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'activate_lower'),
  ('Clamshell Activation', 'clamshell-activation', 'On your side, knees bent, lift the top knee without rolling the hips back.', array['Glute Med', 'Hips'], 0, 1, 0, 0, 0, 0, 0, 'single_leg', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'activate_lower'),
  ('Scapular Push-Up', 'scapular-push-up', 'In a plank, keep the arms straight and let the shoulder blades squeeze together, then push them apart.', array['Serratus Anterior', 'Scapular Stabilizers'], 0, 1, 0, 0, 1, 0, 0, 'upper_push', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'activate_upper'),
  ('Wall Angel', 'wall-angel', 'Back and arms against a wall, slide the arms up and down keeping the elbows and wrists in contact.', array['Lower Traps', 'Scapular Stabilizers'], 0, 0, 0, 0, 1, 0, 2, 'upper_pull', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'activate_upper'),
  ('Prone Y Raise Activation', 'prone-y-raise-activation', 'Face down, thumbs up, lift the arms into a Y without shrugging, and lower slowly.', array['Lower Traps', 'Rear Delts'], 0, 1, 0, 0, 1, 0, 0, 'upper_pull', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'activate_upper'),
  ('Band Pull-Apart Activation', 'band-pull-apart-activation', 'Arms straight in front, pull the band apart to the chest line, shoulder blades back and down.', array['Rear Delts', 'Rhomboids'], 0, 1, 0, 0, 1, 0, 0, 'upper_pull', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array['bands'], 'warmup', 'activate_upper'),
  ('Squat Jump Potentiation', 'squat-jump-potentiation', 'Two or three fast, crisp squat jumps with a soft landing, to wake up the legs before heavy work. Stop well short of effort.', array['Quads', 'Glutes'], 0, 0, 3, 0, 1, 0, 0, 'squat', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'potentiate_lower'),
  ('Pogo Hop Potentiation', 'pogo-hop-potentiation', 'Quick, stiff ankle hops with little knee bend, light and bouncy, a few reps only.', array['Calves', 'Achilles'], 0, 0, 2, 0, 2, 0, 0, 'single_leg', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'potentiate_lower'),
  ('Fast Push-Up Potentiation', 'fast-push-up-potentiation', 'Two or three push-ups as fast as you can while keeping the body straight, to wake up the chest and arms.', array['Chest', 'Triceps'], 0, 0, 2, 0, 1, 0, 0, 'upper_push', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'potentiate_upper'),
  ('Explosive Band Row Potentiation', 'explosive-band-row-potentiation', 'Two or three fast rows against a light band, controlled on the way back.', array['Back', 'Lats'], 0, 0, 2, 0, 1, 0, 0, 'upper_pull', 'bodyweight', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array['bands'], 'warmup', 'potentiate_upper'),
  ('Jog and Jumping Jacks', 'jog-and-jumping-jacks', 'Five minutes of easy jogging mixed with jumping jacks until you are warm.', array['Cardio'], 0, 0, 0, 0, 1, 2, 0, 'locomotion', 'steady', 'beginner', 'field', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'raise'),
  ('High Knee Run', 'high-knee-run', 'Run with fast, tall high knees over about twenty yards, landing on the balls of the feet.', array['Hip Flexors', 'Calves'], 1, 0, 0, 0, 2, 0, 0, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'dynamic_knees'),
  ('Butt Kick Run', 'butt-kick-run', 'Run tall over about twenty yards, flicking the heels up toward the glutes.', array['Hamstrings', 'Calves'], 1, 0, 0, 0, 2, 0, 0, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'dynamic_kicks'),
  ('Walking Lunge with Reach', 'walking-lunge-with-reach', 'Step into a long lunge and reach the arms overhead, then step through into the next one.', array['Hip Flexors', 'Glutes'], 0, 0, 0, 0, 1, 0, 2, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'dynamic_lunge'),
  ('Agility Ladder Series', 'agility-ladder-series', 'One pass through the ladder each of: in-out, lateral run and icky shuffle, quick light feet and eyes up.', array['Calves', 'Hip Flexors'], 0, 0, 0, 1, 3, 0, 0, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array['cones_ladder'], 'warmup', 'footwork_ladder'),
  ('Line Hops', 'line-hops', 'Quick two-foot hops over a line, forward and back then side to side, light and fast.', array['Calves', 'Ankles'], 0, 0, 1, 0, 3, 0, 0, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'footwork_line'),
  ('Build-Up Stride', 'build-up-stride', 'Run twenty yards building from about 70 percent to 90 percent of top speed, then walk back.', array['Hamstrings', 'Glutes'], 3, 0, 0, 0, 1, 0, 0, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'strides_build'),
  ('Ankle Pogo Warm-Up', 'ankle-pogo-warm-up', 'Ten quick pogo hops on the balls of the feet, stiff ankles, minimal ground time.', array['Calves', 'Achilles'], 0, 0, 2, 0, 2, 0, 0, 'locomotion', 'drill', 'beginner', 'field', array[]::public.limitation_body_area[], array[]::text[], 'warmup', 'strides_pogo')
on conflict (slug) do nothing;

update public.exercises e set exercise_tier = 'warmup', warmup_role = v.role
from (values
  ('90/90 Hip Switch', 'mobilize_lower'),
  ('Adductor Rockback', 'mobilize_lower'),
  ('Ankle Wall Mobility', 'mobilize_lower'),
  ('Frog Stretch Rockback', 'mobilize_lower'),
  ('Leg Swing Series', 'mobilize_lower'),
  ('Walking Quad and Hamstring Reach', 'mobilize_lower'),
  ('Hurdle Mobility Walk', 'mobilize_lower'),
  ('World''s Greatest Stretch', 'mobilize_full'),
  ('Inchworm', 'mobilize_full'),
  ('Lunge with Rotation', 'mobilize_full'),
  ('Shoulder CARs', 'mobilize_upper'),
  ('Thoracic Open Book', 'mobilize_upper'),
  ('Band Shoulder Warm-Up', 'mobilize_upper'),
  ('A-Skip', 'dynamic_skip'),
  ('B-Skip', 'dynamic_skip'),
  ('C-Skip', 'dynamic_skip'),
  ('Carioca', 'dynamic_lateral'),
  ('Ankling Drill', 'dynamic_ankle'),
  ('Wall Drive March', 'dynamic_march'),
  ('Backward Run', 'dynamic_back'),
  ('Agility Ladder Icky Shuffle', 'footwork_ladder_pattern'),
  ('Ladder In-Out', 'footwork_ladder_pattern'),
  ('Ladder Lateral Run', 'footwork_ladder_pattern')
) as v(name, role) where e.name = v.name;

-- static stretches belong to recovery days, never to a warm-up
update public.exercises set exercise_tier = 'recovery' where name in ('Calf and Achilles Stretch', 'Deep Squat Hold', 'Couch Stretch', 'Sleeper Stretch');
