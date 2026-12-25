-- Generator step 4: every core exercise belongs to one category (anti-extension, anti-rotation, anti-lateral flexion,
-- flexion, rotational power) so a week can train the trunk in several ways. Additive: a column, tags, and four exercises.
alter table public.exercises add column if not exists core_category text;

insert into public.exercises (name, slug, description, muscle_groups, attr_speed, attr_strength, attr_power, attr_agility, attr_coordination, attr_conditioning, attr_mobility, movement_pattern, prescription_mode, min_level, setting, loaded_areas, required_equipment, exercise_tier, sub_pattern, core_category)
values
  ('Reverse Crunch', 'reverse-crunch', 'On your back, curl the knees toward the chest and lift the hips a few centimetres, then lower slowly without swinging.', array['Abs', 'Hip Flexors'], 0, 3, 0, 0, 1, 0, 0, 'core', 'bodyweight', 'beginner', 'either', array[]::public.limitation_body_area[], array[]::text[], 'core', 'core_flexion_curl', 'flexion'),
  ('Hanging Leg Raise', 'hanging-leg-raise', 'Hang from a bar and raise straight legs to hip height without swinging, then lower under control.', array['Abs', 'Hip Flexors'], 0, 5, 0, 0, 2, 0, 0, 'core', 'bodyweight', 'intermediate', 'weight_room', array['shoulder']::public.limitation_body_area[], array['pull_up_bar'], 'core', 'core_flexion_hang', 'flexion'),
  ('Dumbbell Plank Row', 'dumbbell-plank-row', 'In a wide-footed plank with a dumbbell in each hand, row one arm up without letting the hips twist, then switch.', array['Abs', 'Lats'], 0, 5, 0, 0, 3, 0, 0, 'core', 'loaded', 'intermediate', 'weight_room', array['shoulder']::public.limitation_body_area[], array['dumbbells'], 'core', 'core_antirotation_row', 'anti_rotation'),
  ('Band Rotational Chop', 'band-rotational-chop', 'Anchor a band at hip height and rotate through the hips and trunk, driving the band across the body fast and controlling the return.', array['Obliques', 'Abs'], 0, 3, 5, 0, 2, 0, 0, 'rotational', 'ballistic', 'beginner', 'weight_room', array[]::public.limitation_body_area[], array['bands'], 'core', 'core_rotation_band', 'rotational_power')
on conflict (slug) do nothing;

update public.exercises e set core_category = v.cat
from (values
  ('Ab Wheel Rollout', 'anti_extension'), ('Dead Bug', 'anti_extension'), ('Plank', 'anti_extension'), ('Farmer''s Carry', 'anti_extension'),
  ('Bird Dog', 'anti_rotation'), ('Pallof Press', 'anti_rotation'), ('Turkish Get-Up', 'anti_rotation'),
  ('Copenhagen Plank', 'anti_lateral'), ('Side Plank', 'anti_lateral'), ('Suitcase Carry', 'anti_lateral'), ('Bottoms-Up Kettlebell Carry', 'anti_lateral'),
  ('Hanging Knee Raise', 'flexion'), ('Hollow Body Hold', 'flexion'),
  ('Cable Woodchop', 'rotational_power'), ('Landmine Rotation', 'rotational_power'), ('Medicine Ball Rotational Throw', 'rotational_power')
) as v(name, cat) where e.name = v.name;
