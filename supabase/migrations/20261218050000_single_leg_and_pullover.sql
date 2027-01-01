-- Generator step 2: bodyweight athletes had no single-leg secondary lift, and a dumbbell-only athlete's only vertical pull
-- was filed as an accessory. Additive: two new exercises and one updated tag.
update public.exercises set exercise_tier = 'secondary' where slug = 'dumbbell-pullover';
insert into public.exercises (name, slug, description, muscle_groups, attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility, movement_pattern, prescription_mode, min_level, setting, loaded_areas, required_equipment, exercise_tier, sub_pattern)
values
  ('Bodyweight Split Squat', 'bodyweight-split-squat', 'Long stride, lower the back knee toward the floor with the front shin upright, then drive up through the front heel.', array['Quads', 'Glutes'], 0, 5, 0, 0, 2, 0, 1, 'single_leg', 'bodyweight', 'beginner', 'weight_room', array['knee']::public.limitation_body_area[], array[]::text[], 'secondary', 'single_leg_split'),
  ('Bodyweight Reverse Lunge', 'bodyweight-reverse-lunge', 'Step back into a lunge, touch the knee down lightly, and drive back to standing without pushing off the back foot.', array['Quads', 'Glutes'], 0, 4, 0, 0, 3, 0, 1, 'single_leg', 'bodyweight', 'beginner', 'weight_room', array['knee']::public.limitation_body_area[], array[]::text[], 'secondary', 'single_leg_lunge')
on conflict (slug) do nothing;
