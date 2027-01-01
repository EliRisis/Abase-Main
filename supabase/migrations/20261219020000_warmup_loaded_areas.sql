-- Generator step 3: warm-up drills that load a joint must say so, so a flagged area keeps them out of the warm-up.
update public.exercises set loaded_areas = array['knee']::public.limitation_body_area[] where slug in ('squat-jump-potentiation', 'air-squat-prep');
update public.exercises set loaded_areas = array['ankle_foot']::public.limitation_body_area[] where slug in ('pogo-hop-potentiation', 'line-hops', 'ankle-pogo-warm-up', 'jump-rope-raise');
update public.exercises set loaded_areas = array['shoulder']::public.limitation_body_area[] where slug in ('scapular-push-up', 'fast-push-up-potentiation');
