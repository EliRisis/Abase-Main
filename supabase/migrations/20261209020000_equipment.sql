-- Equipment checklist. Additive: each exercise says what it needs, each athlete says what they have.
alter table public.exercises add column if not exists required_equipment text[] not null default '{}';
alter table public.profiles add column if not exists equipment text[];

comment on column public.exercises.required_equipment is 'Equipment keys this needs, all of them. "a|b" means either one. Empty = nothing.';
comment on column public.profiles.equipment is 'Equipment keys the athlete has. null = not chosen yet.';

update public.exercises set required_equipment = array['ab_wheel']::text[]
  where slug in ('ab-wheel-rollout');
update public.exercises set required_equipment = array['cones_ladder']::text[]
  where slug in ('agility-ladder-icky-shuffle', 'ladder-in-out', 'ladder-lateral-run', '5-0-5-turn-drill', 'backpedal-break', 'box-drill', 'closeout-drill', 'cone-shuttle-5-10-5', 'cross-field-tempo', 'curved-sprint', 'deceleration-stick', 'defensive-slide-drill', 'drop-step-drill', 'drop-step-route-run', 'figure-8-run', 'ground-ball-shuffle', 'hexagon-hops', 'in-and-out-sprint', 'lateral-shuffle-and-sprint', 'mirror-drill', 'pocket-slide-drill', 'reactive-cone-sprint', 'shuttle-intervals-15-15', 'shuttle-run', 'sprint-float-sprint', 'suicide-ladder-run', 't-drill', 'three-cone-drill', 'three-hundred-yard-shuttle', 'w-drill', 'y-drill-reaction', 'zig-zag-cut-drill');
update public.exercises set required_equipment = array['cardio']::text[]
  where slug in ('assault-bike-intervals', 'rowing-intervals');
update public.exercises set required_equipment = array['balls']::text[]
  where slug in ('high-ball-jump-catch', 'wall-ball-reaction-drill', 'reaction-ball-drill', 'tennis-ball-reaction-catch');
update public.exercises set required_equipment = array['barbell']::text[]
  where slug in ('barbell-row', 'conventional-deadlift', 'hang-power-clean');
update public.exercises set required_equipment = array['barbell', 'rack']::text[]
  where slug in ('back-squat', 'front-squat', 'good-morning', 'inverted-row', 'overhead-press', 'push-press');
update public.exercises set required_equipment = array['barbell', 'bench']::text[]
  where slug in ('barbell-hip-thrust');
update public.exercises set required_equipment = array['barbell', 'bench', 'rack']::text[]
  where slug in ('barbell-bench-press');
update public.exercises set required_equipment = array['barbell', 'landmine']::text[]
  where slug in ('landmine-press', 'landmine-rotation');
update public.exercises set required_equipment = array['battle_ropes']::text[]
  where slug in ('battle-rope-waves');
update public.exercises set required_equipment = array['bench']::text[]
  where slug in ('copenhagen-plank');
update public.exercises set required_equipment = array['cable']::text[]
  where slug in ('cable-chest-fly', 'cable-curl', 'cable-triceps-pushdown', 'cable-woodchop', 'face-pull', 'lat-pulldown', 'seated-cable-row', 'straight-arm-pulldown');
update public.exercises set required_equipment = array['cable|bands']::text[]
  where slug in ('pallof-press');
update public.exercises set required_equipment = array['dip_bars']::text[]
  where slug in ('parallel-bar-dip');
update public.exercises set required_equipment = array['dumbbells|kettlebells']::text[]
  where slug in ('goblet-squat', 'suitcase-carry', 'farmers-carry');
update public.exercises set required_equipment = array['dumbbells']::text[]
  where slug in ('lateral-lunge', 'one-arm-dumbbell-row', 'dumbbell-curl', 'dumbbell-floor-press', 'dumbbell-lateral-raise', 'dumbbell-rear-delt-fly', 'dumbbell-romanian-deadlift', 'dumbbell-shoulder-press', 'dumbbell-shrug', 'hammer-curl', 'overhead-triceps-extension', 'reverse-lunge', 'single-leg-romanian-deadlift', 'forearm-flexor-extensor-curl', 'cuban-press', 'y-t-w-raise');
update public.exercises set required_equipment = array['dumbbells', 'bench']::text[]
  where slug in ('bulgarian-split-squat', 'chest-supported-dumbbell-row', 'dumbbell-bench-press', 'dumbbell-chest-fly', 'incline-dumbbell-press');
update public.exercises set required_equipment = array['hurdles']::text[]
  where slug in ('continuous-hurdle-hop', 'hurdle-mobility-walk', 'hurdle-hop', 'lateral-hurdle-hop', 'wicket-run');
update public.exercises set required_equipment = array['jump_rope']::text[]
  where slug in ('jump-rope');
update public.exercises set required_equipment = array['kettlebells']::text[]
  where slug in ('bottoms-up-kettlebell-carry', 'kettlebell-swing', 'turkish-get-up');
update public.exercises set required_equipment = array['machines']::text[]
  where slug in ('leg-extension', 'lying-leg-curl', 'machine-chest-press');
update public.exercises set required_equipment = array['med_ball']::text[]
  where slug in ('med-ball-chest-pass', 'med-ball-overhead-backward-toss', 'med-ball-rotational-throw', 'med-ball-scoop-toss', 'med-ball-slam', 'med-ball-step-behind-throw');
update public.exercises set required_equipment = array['plyo_box']::text[]
  where slug in ('box-jump', 'depth-jump', 'seated-box-jump', 'single-leg-box-jump', 'step-up');
update public.exercises set required_equipment = array['pull_up_bar']::text[]
  where slug in ('chin-up', 'hanging-knee-raise', 'pull-up');
update public.exercises set required_equipment = array['bands']::text[]
  where slug in ('band-external-rotation', 'band-internal-rotation', 'band-pull-apart', 'band-row', 'band-shoulder-warmup', 'banded-lateral-walk', 'spanish-squat');
update public.exercises set required_equipment = array['sled']::text[]
  where slug in ('resisted-sled-sprint', 'sled-drag-backward', 'sled-push');
update public.exercises set required_equipment = array['sliders']::text[]
  where slug in ('hamstring-slider-curl');
update public.exercises set required_equipment = array['trap_bar']::text[]
  where slug in ('trap-bar-deadlift', 'trap-bar-jump');

-- athletes who already have an account keep what their old equipment level allowed
update public.profiles set equipment = case coalesce(equipment_access::text, 'full_gym')
    when 'bodyweight' then '{}'::text[]
    when 'home' then array['dumbbells', 'kettlebells', 'med_ball', 'bench', 'pull_up_bar', 'bands', 'plyo_box', 'ab_wheel', 'sliders', 'jump_rope', 'cones_ladder', 'hurdles', 'balls']::text[]
    else array['barbell', 'dumbbells', 'kettlebells', 'trap_bar', 'landmine', 'med_ball', 'rack', 'bench', 'pull_up_bar', 'dip_bars', 'cable', 'machines', 'cardio', 'bands', 'plyo_box', 'sled', 'battle_ropes', 'ab_wheel', 'sliders', 'jump_rope', 'cones_ladder', 'hurdles', 'balls']::text[]
  end
where onboarded and equipment is null;
