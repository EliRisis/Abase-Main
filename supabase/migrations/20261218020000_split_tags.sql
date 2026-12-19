-- Generator step 2: a beginner (no pull-up bar work yet) still needs a vertical pull to build a main lift from.
-- Additive: updated tags on existing rows only.
update public.exercises set exercise_tier = 'main' where name in ('Lat Pulldown', 'Band Lat Pulldown');
