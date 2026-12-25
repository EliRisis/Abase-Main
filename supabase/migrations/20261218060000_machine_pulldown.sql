-- Generator step 2: a beginner without a pull-up bar had one vertical pull (the cable lat pulldown), so a six-day week repeated it.
-- Additive: one new tagged exercise.
insert into public.exercises (name, slug, description, muscle_groups, attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility, movement_pattern, prescription_mode, min_level, setting, loaded_areas, required_equipment, exercise_tier, sub_pattern)
values
  ('Machine Lat Pulldown', 'machine-lat-pulldown', 'Seated at the pulldown machine, pull the bar to the upper chest with the elbows driving down, then return under control.', array['Lats', 'Biceps'], 0, 6, 0, 0, 1, 0, 0, 'upper_pull', 'loaded', 'beginner', 'weight_room', array['shoulder']::public.limitation_body_area[], array['machines'], 'secondary', 'v_pull_pulldown')
on conflict (slug) do nothing;
