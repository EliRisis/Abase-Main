-- Generator step 4: dumbbell-only athletes at rotational positions had no rotational power exercise. Additive: one exercise.
insert into public.exercises (name, slug, description, muscle_groups, attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility, movement_pattern, prescription_mode, min_level, setting, loaded_areas, required_equipment, exercise_tier, sub_pattern, core_category)
values
  ('Dumbbell Woodchop', 'dumbbell-woodchop', 'Hold one dumbbell with both hands, rotate through the hips and drive it diagonally from high to low across the body, pivoting the back foot.', array['Obliques', 'Abs'], 0, 4, 5, 0, 2, 0, 0, 'rotational', 'ballistic', 'beginner', 'weight_room', array['low_back']::public.limitation_body_area[], array['dumbbells'], 'core', 'core_rotation_dumbbell', 'rotational_power')
on conflict (slug) do nothing;
