-- Generator step 2: a six-day week trains the squat pattern four times, and a beginner's pool had only three squat lifts.
-- Additive: two new exercises, tagged.
insert into public.exercises (name, slug, description, muscle_groups, attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility, movement_pattern, prescription_mode, min_level, setting, loaded_areas, required_equipment, exercise_tier, sub_pattern)
values
  ('Dumbbell Front Squat', 'dumbbell-front-squat', 'Hold a dumbbell in each hand at the shoulders, elbows forward, squat to parallel and stand tall.', array['Quads', 'Glutes', 'Core'], 0, 6, 1, 0, 2, 0, 0, 'squat', 'loaded', 'beginner', 'weight_room', array['knee']::public.limitation_body_area[], array['dumbbells'], 'main', 'squat_bilateral'),
  ('Leg Press', 'leg-press', 'Feet shoulder width on the plate, lower until the knees reach about 90 degrees, then press without locking out.', array['Quads', 'Glutes'], 0, 7, 1, 0, 1, 0, 0, 'squat', 'loaded', 'beginner', 'weight_room', array['knee']::public.limitation_body_area[], array['machines'], 'secondary', 'squat_press')
on conflict (slug) do nothing;
