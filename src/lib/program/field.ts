// Field and court work, in one place: how far each drill goes, how long to rest, how to do it alone, and what each position
// needs. The generator, the session screens and the audit all read this file, so a new drill or position is one more entry.
//
// Where the numbers come from:
// - Sprints rest long: 2-7 min for 10-50 m accelerations and 4-15 min for top speed in elite sprinters (Haugen et al. 2019,
//   PMC6872694). Sessions here have to fit a school day, so 2 and 3 min with fewer sprints.
// - Repeated sprints: 15-25 m with 30 s or more keeps every rep fast, longer or shorter rest makes it conditioning
//   (Thurlow et al., Sports Medicine 2023, s40279-023-01853-w; reference protocol 6 x 30 m, 20 s rest).
// - Football plays average about 5.5 s of work and 33 s of rest (GSSI Sports Science Exchange 143).
import type { Attribute } from "./attributes";

/** What a drill is, which sets its default number of sets and its rest. */
export type DrillKind = "start" | "top" | "cut" | "jump" | "skill" | "engine";

export interface Drill {
  kind: DrillKind;
  /** One set, in words the session screen can read: "20 yd", "5 drops". Jumps leave it out and keep the general jump prescription. */
  dose?: string;
  sets?: number;
  /** Seconds. */
  rest?: number;
  /** One or two plain sentences that work for an athlete on their own. */
  how: string;
}

/** Sets at full volume and rest in seconds. */
export const KIND_DEFAULT: Record<DrillKind, { sets: number; rest: number }> = {
  start: { sets: 4, rest: 120 },
  top: { sets: 3, rest: 180 },
  cut: { sets: 4, rest: 90 },
  jump: { sets: 3, rest: 90 },
  skill: { sets: 3, rest: 60 },
  engine: { sets: 6, rest: 45 },
};

const start = (dose: string, how: string, o: Partial<Drill> = {}): Drill => ({ kind: "start", dose, how, ...o });
const top = (dose: string, how: string, o: Partial<Drill> = {}): Drill => ({ kind: "top", dose, how, ...o });
const cut = (dose: string, how: string, o: Partial<Drill> = {}): Drill => ({ kind: "cut", dose, how, ...o });
const jump = (how: string, dose?: string): Drill => ({ kind: "jump", how, dose });
const skill = (dose: string, how: string, o: Partial<Drill> = {}): Drill => ({ kind: "skill", dose, how, ...o });
const engine = (dose: string, sets: number, rest: number, how: string): Drill => ({ kind: "engine", dose, sets, rest, how });

export const DRILLS: Record<string, Drill> = {
  // ---- speed: starts
  "ten-yard-acceleration": start("10 yd", "Start in a staggered stance, stay low and push the ground behind you for 10 yards."),
  "twenty-yard-sprint": start("20 yd", "Push out low, then rise a little with every step until you are upright at 20 yards."),
  "falling-start": start("15 yd", "Stand tall, lean forward until you have to step, then sprint out low for 15 yards."),
  "push-up-start-sprint": start("15 yd", "Lie face down with hands by your chest. Pop up and sprint 15 yards as fast as you can."),
  "band-resisted-court-sprint": start("15 yd", "Pull a light sled, or a band tied to something solid, and sprint low for 15 yards or until the band is tight."),
  "resisted-sled-sprint": start("15 yd", "Pull a light sled for 15 yards, leaning forward and pushing the ground back. If it feels like a grind, take weight off."),
  "hill-sprint": start("20 yd", "Sprint 20 yards up a moderate hill with long, powerful steps. Walk down."),
  "stair-sprint": start("1 flight", "Drive up one flight of stairs or bleachers, one or two steps at a time. Walk down holding the rail."),
  // ---- speed: top speed
  "forty-yard-sprint": top("40 yd", "Sprint 40 yards all out. Push low for the first 10, then run tall with loose shoulders."),
  "sixty-yard-dash": top("60 yd", "Sprint 60 yards all out. Rise by 20 yards and hold your speed through the line.", { sets: 2 }),
  "flying-sprint-30": top("30 yd", "Build up for 20 yards, then run the next 30 at top speed, tall and relaxed. Time only the 30."),
  "full-court-sprint": top("30 yd", "Sprint baseline to baseline, about 30 yards. Leave room to slow down before any wall."),
  "half-court-flying-sprint": top("15 yd", "Build up over the first half of the court, then hold top speed through the second half."),
  "half-court-build-up-sprint": top("15 yd", "Speed up smoothly over half the court, from about 60 to 90 percent of your top speed.", { rest: 90 }),
  "build-up-sprint": top("40 yd", "Speed up smoothly over 40 yards and finish at about 90 percent.", { rest: 120 }),
  "curved-sprint": top("30 yd", "Set cones in a wide curve and sprint it for 30 yards, leaning in. Switch direction each time."),
  "in-and-out-sprint": top("40 yd", "Mark every 10 yards. Go hard for 10, relax for 10, hard for 10, relax for 10, without slowing much."),
  "sprint-float-sprint": top("60 yd", "Sprint 20 yards, stay fast but relaxed for 20, then sprint the last 20.", { sets: 2 }),
  "wicket-run": top("20 yd", "Set mini hurdles about 5 feet apart, or wherever your stride lands. Run over them tall with high knees for 20 yards.", { rest: 120 }),

  // ---- agility
  "three-cone-drill": cut("30 yd", "Three cones in an L, 5 yards apart. Sprint to the first and back, then run around the second and third and return."),
  "5-0-5-turn-drill": cut("20 yd", "Sprint 15 yards to a line, plant one foot, turn and sprint 5 yards back. Switch the plant foot each set."),
  "box-drill": cut("20 yd", "Four cones in a 5-yard square. Sprint up, shuffle across, backpedal, shuffle back."),
  "cone-shuttle-5-10-5": cut("20 yd", "Three cones 5 yards apart. Start in the middle, sprint 5 to one side, 10 across, then 5 back through the middle."),
  "crossover-step-and-go": cut("10 yd", "From an athletic stance, cross the far leg over and sprint 10 yards sideways. Switch sides each set."),
  "deceleration-stick": cut("10 yd", "Sprint 10 yards, then stop in two or three low steps and freeze for 2 seconds."),
  "figure-8-run": cut("20 yd", "Two cones 5 yards apart. Run a tight figure eight around them twice, leaning into each turn."),
  "lateral-shuffle-and-sprint": cut("15 yd", "Shuffle 5 yards staying low, then turn your hips and sprint 10. Switch sides each set."),
  "mirror-drill": cut("10 s", "Two cones 5 yards apart. Shuffle between them for 10 seconds and change direction at random, as if someone is trying to lose you."),
  "reaction-ball-drill": cut("6 catches", "Drop or toss a reaction ball, or a tennis ball on rough ground, and catch it after one bounce."),
  "reactive-cone-sprint": cut("10 yd", "Stand between two cones 5 yards to each side. Toss a ball up, and sprint to the cone on the side it bounces toward, then back."),
  "shuttle-run": cut("40 yd", "Two cones 10 yards apart. Sprint there and back twice, touching the line each time."),
  "t-drill": cut("40 yd", "Cones in a T: sprint 10 yards up, shuffle 5 left, 10 right, 5 back to the middle, then backpedal home."),
  "w-drill": cut("25 yd", "Five cones in a W, 5 yards apart. Backpedal to the back cones and drive forward to the front ones."),
  "wall-ball-reaction-drill": cut("8 catches", "Stand 6 to 10 feet from a wall. Throw a ball at different angles and move your feet to catch it."),
  "y-drill-reaction": cut("15 yd", "Sprint 5 yards toward a cone, decide at the last step, then cut left or right and sprint 10."),
  "zig-zag-cut-drill": cut("20 yd", "Five cones in a zig-zag, 5 yards apart. Plant the outside foot at each cone and push off hard."),

  // ---- jumps (sets, reps and ground contacts come from the general jump prescription)
  "box-jump": jump("Jump onto a box and land quietly with bent knees. Stand up, then step down."),
  "broad-jump": jump("Swing your arms and jump forward as far as you can. Stick the landing before the next one."),
  "continuous-hurdle-hop": jump("Hop over a row of hurdles without pausing. Get off the ground fast."),
  "depth-jump": jump("Step off a low box, land on both feet and jump straight up as fast as you can."),
  "hexagon-hops": jump("Mark a hexagon with sides about 2 feet long. Start in the middle and hop out and back over each side."),
  "hop-and-stick": jump("Hop forward or sideways on one leg and freeze the landing for 2 seconds. Do both legs."),
  "jump-squat": jump("Squat down, jump as high as you can and land softly. Reset before each one."),
  "lateral-bound": jump("Push off one leg, jump sideways and land on the other. Hold each landing for a second."),
  "lateral-hurdle-hop": jump("Hop sideways over low hurdles with both feet. Quick feet, level hips."),
  "med-ball-overhead-backward-toss": jump("Face away from open space, dip, then throw the ball up and back over your head. Walk to get it."),
  "med-ball-step-behind-throw": jump("Stand side-on to a wall or open space, step behind and rotate hard into the throw. Do both sides."),
  "hurdle-hop": jump("Hop over low hurdles with both feet, quick off the ground."),
  "pogo-hop": jump("Bounce on the balls of your feet with nearly straight knees. Short, springy ground contacts."),
  "seated-box-jump": jump("Sit on a bench, then jump from the seat onto a box. Step down."),
  "short-bound-series": jump("Bound forward on nearly straight legs for 10 yards. Walk back.", "10 yd"),
  "single-leg-bound": jump("Push off one leg and drive the other knee up to jump forward as far as you can. Switch legs."),
  "single-leg-box-jump": jump("Jump off one leg onto a low box and land under control. Step down and do both legs."),
  "single-leg-hop-matrix": jump("On one leg, hop forward, back, left and right. Stick every landing, then switch legs."),
  "skater-jump": jump("Jump side to side like a speed skater, landing on one leg each time."),
  "skips-for-distance": jump("Skip for 20 yards, covering as much ground as you can with every skip.", "20 yd"),
  "skips-for-height": jump("Skip for 20 yards, driving the knee and arms to go as high as you can.", "20 yd"),
  "split-squat-jump": jump("From a lunge, jump and switch legs in the air. Land softly with the front knee steady."),
  "standing-triple-jump": jump("From standing, link three big jumps: one leg, the other leg, then land on both feet."),
  "straight-leg-bound": jump("Run on nearly straight legs for 20 yards, pulling the ground under you.", "20 yd"),
  "trap-bar-jump": jump("With a light trap bar, jump as high as you can. Reset your stance each time."),
  "tuck-jump": jump("Jump straight up and pull your knees toward your chest. Land softly."),
  "vertical-pogo-series": jump("Bounce straight up off stiff ankles, spending as little time on the ground as you can."),

  // ---- conditioning
  "play-bursts": engine("10 yd", 8, 30, "Explode for 10 yards like the ball was just snapped, walk back and go again after 30 seconds. That is the rhythm of a real drive."),
  "repeat-sprint-30m": engine("30 m", 6, 30, "Sprint 30 meters, about 33 yards, and turn around. Try to hold the same time on every rep."),
  "tempo-run-200": engine("200 m", 4, 90, "Run 200 meters, half a track lap, at about 70 percent. You should finish feeling smooth."),
  "three-hundred-yard-shuttle": engine("300 yd", 2, 180, "Two lines 50 yards apart. Run there and back three times without stopping."),
  "assault-bike-intervals": engine("10 s", 8, 40, "Go all out for 10 seconds, then pedal easily until the rest is over."),
  "baseline-shuttle-intervals": engine("60 yd", 4, 75, "From the baseline, sprint to the free-throw line and back, then to half court and back, then full court and back."),
  "battle-rope-waves": engine("10 s", 8, 30, "Make fast alternating waves for 10 seconds with knees bent and chest up."),
  "bear-crawl": engine("10 yd", 6, 30, "Knees an inch off the ground, move the opposite hand and foot. Crawl 10 yards as fast as you can stay flat."),
  "box-to-box-repeat-runs": engine("70 yd", 6, 60, "Run from one penalty box to the other at a hard pace you can repeat. Jog back during the rest."),
  "broad-jump-burpee": engine("5 reps", 5, 40, "Drop to a push-up, stand and jump forward. Do 5 quick ones in a row."),
  burpee: engine("15 s", 6, 45, "Chest to the floor, stand up and jump. Keep a steady pace for 15 seconds."),
  "court-change-of-pace-laps": engine("8 min", 1, 0, "Jog around the court. Run the long sides fast every second lap and jog the rest."),
  "court-repeat-sprints": engine("30 yd", 6, 30, "Sprint baseline to baseline and turn around. Try to hold the same speed on every rep."),
  "court-tempo-lengths": engine("60 yd", 6, 45, "Run down the court and back at about 70 percent, turning smoothly at the end."),
  "court-width-gassers": engine("65 yd", 4, 75, "Sprint sideline to sideline four times without stopping."),
  "court-width-tempo": engine("30 yd", 8, 30, "Run sideline to sideline and back at a smooth pace, about 70 percent."),
  "cross-field-tempo": engine("50 yd", 8, 40, "Run across the field at about 70 percent and walk the end line to recover."),
  "easy-court-laps": engine("15 min", 1, 0, "Easy laps at a pace where you could still talk."),
  "fartlek-run": engine("12 min", 1, 0, "Keep running the whole time. Pick up the pace for 20 to 60 seconds whenever you like, then jog."),
  "gasser-sprints": engine("100 yd", 4, 90, "Sprint across the field and back, about 100 yards, touching the line at the turn."),
  "half-court-tempo-strides": engine("15 yd", 8, 30, "Relaxed strides over half the court at about 70 percent. Walk back."),
  "jump-rope": engine("30 s", 6, 30, "Skip on the balls of your feet with small jumps and quiet landings."),
  "mountain-climber": engine("20 s", 6, 40, "Hands under shoulders, hips level, drive your knees forward fast."),
  "rowing-intervals": engine("20 s", 8, 40, "Push with the legs first, then swing the body and pull. Row easily until the rest is over."),
  "shuttle-intervals-15-15": engine("15 s", 8, 15, "Two cones 10 yards apart. Run back and forth hard for 15 seconds, rest 15, go again."),
  "suicide-ladder-run": engine("100 yd", 4, 90, "Lines at 5, 10, 15 and 20 yards. Sprint to each one and back without stopping, touching every line."),
  "tempo-strides": engine("60 yd", 6, 45, "Relaxed strides over 60 yards at about 70 percent. Walk back."),
  "zone-2-run": engine("20 min", 1, 0, "Run at a pace where you could still talk in full sentences."),

  // ---- position work: football
  "three-point-start": skill("5 yd", "Get in your stance, one hand down. Set your own snap in your head, explode out low and drive for 5 yards.", { sets: 4 }),
  "fit-and-drive-footwork": skill("5 yd", "Short, powerful first step with hands up as if hitting a block, then choppy steps for 5 yards.", { sets: 4 }),
  "pass-set-kick-slide": skill("5 yd", "From your stance, kick back with the outside foot and slide 5 yards, hands inside, chest up. Do both sides."),
  "lateral-block-shuffle": skill("10 yd", "Low stance, shuffle 5 yards and back without your feet clicking. Keep your shoulders square."),
  "backpedal-break": skill("15 yd", "Backpedal 5 yards, plant and break at 45 degrees for 10 yards. Switch sides each set."),
  "drop-step-drill": skill("10 yd", "From your stance, drop one foot back to open the hips, then run to a cone 10 yards away on an angle. Switch sides."),
  "release-off-the-line-drill": skill("15 yd", "Put a cone or bag 1 yard ahead. Beat it with a quick step or swim move, then run straight for 15 yards."),
  "stem-and-break-route": skill("15 yd", "Run 10 yards at full speed, sink your hips at the cone and break 5 yards to the sideline. Switch sides."),
  "comeback-route-run": skill("15 yd", "Run 12 yards, plant hard and come back 3 yards. Finish with your hands ready to catch."),
  "drop-step-route-run": skill("15 yd", "Drop step to open the hips, then run the angle for 15 yards and stay fast through the turn. Switch sides."),
  "high-ball-jump-catch": skill("5 catches", "Throw the ball high in front of you, or off a wall. Run under it, jump and catch it with your arms straight."),
  "three-step-drop-footwork": skill("5 drops", "Three quick steps back, set your feet and make the throwing motion. Throw into a net or wall if you have one."),
  "five-step-drop-footwork": skill("5 drops", "Five steps back, gather, step up and make the throwing motion. Stay balanced over your feet."),
  "pocket-slide-drill": skill("10 s", "Two cones 3 yards apart. Slide between them and step up with small steps for 10 seconds, ball high, eyes downfield."),
  "rollout-and-set-footwork": skill("10 yd", "Take a short drop, roll out 8 to 10 yards, turn your shoulders to the target and set to throw. Switch sides."),
  "climb-and-escape-sprint": skill("15 yd", "Drop back 5 yards, step up, pick a side late and sprint 10 yards as if the pocket broke."),
  "hitch-and-reset-footwork": skill("5 drops", "Take a three-step drop, hitch up, then reset your feet to a second target left or right before the throwing motion."),
  // basketball
  "change-of-pace-drive-drill": skill("15 yd", "Dribble at a cone, slow down and lift your eyes, then explode past it to the basket. Switch hands.", { sets: 4 }),
  "jab-step-drive-start": skill("5 each side", "Hold the ball ready to shoot, dribble or pass. Jab one foot, then drive past a cone with three hard steps."),
  "closeout-drill": skill("5 reps", "Sprint from the basket to the three-point line, chop your last steps and land balanced with one hand high."),
  "defensive-slide-drill": skill("15 yd", "Low stance. Slide 5 yards, back, and over again without your feet crossing."),
  "curl-cut-and-catch-footwork": skill("5 each side", "Run tight around a cone, land on two feet and square up to shoot. Toss the ball ahead of you and catch it, or shoot after picking it up."),
  "rim-run-and-seal-drill": skill("25 yd", "Sprint from half court or farther to the rim, stop, turn and hold a wide base as if sealing a defender for 2 seconds."),
  "suicide-sprints": skill("100 yd", "Sprint to each court line and back, touching every line: free throw, half court, far free throw, far baseline.", { sets: 2, rest: 90 }),
  // soccer
  "check-and-go-sprint": skill("20 yd", "Jog away, check back two steps toward an imaginary pass, then turn and burst 15 yards into space."),
  "near-post-run-and-finish-footwork": skill("15 yd", "Start at the edge of the box, sprint across to the near post and take two quick finishing steps. Switch sides."),
  "off-the-shoulder-run": skill("20 yd", "Use a cone as the defender. Curve your run around its shoulder and accelerate into the gap. Switch sides."),
  "far-post-arc-run": skill("20 yd", "Start central, bend your run wide behind a cone and attack the far post. Finish with a volley or header motion."),
  "back-to-goal-spin-finish": skill("5 each side", "Stand with your back to goal and a ball at your feet. Fake one way, roll it the other, turn and shoot."),
  "receive-and-turn-sprint": skill("25 yd", "Come short 5 yards, turn on your outside foot as if letting a pass run, and sprint 20 yards. Switch sides."),
  "scan-and-turn-drill": skill("5 each side", "Pass off a wall or roll the ball ahead. Look over both shoulders before it arrives, turn on your first touch and burst three steps."),
  "press-and-recover-run": skill("20 yd", "Sprint 10 yards to press a cone, slow down side-on, then turn and sprint 10 yards back into position."),
  "wall-pass-and-go": skill("5 each side", "Pass off a wall, bench or rebound net, take your touch past a cone and sprint 5 yards."),
  "dribble-and-carry-sprint": skill("25 yd", "Dribble through three cones, then push the ball ahead and carry it at full speed for 15 yards."),
  "shadow-and-recover-sprint": skill("15 yd", "Backpedal 5 yards side-on, as if tracking a runner, then turn your hips and sprint 10 yards back toward goal. Switch sides."),
  "goal-line-shuffle-and-set": skill("8 yd", "Shuffle along the goal line. Every few steps, at random, hop into your set position with hands ready."),
  "set-position-reaction-dive": skill("4 each side", "From your set position, throw the ball off a wall and dive low to stop it. No wall: roll it to one side and dive onto it."),
  "diving-save-progression": skill("4 each side", "Place a ball to your side and dive onto it. Start from your knees, then a squat, then standing. Land on your side, not your elbow."),
  // baseball
  "home-to-first-sprint": skill("30 yd", "Take a dry swing, then sprint 30 yards (90 feet) and run through the base.", { sets: 3, rest: 120 }),
  "base-path-lead-and-break": skill("15 yd", "Take your lead and pick your own moment to go. Cross over and sprint 15 yards.", { rest: 75 }),
  "round-the-bases-turn-sprint": skill("60 yd", "Sprint first to third, about 60 yards. Swing wide before the bag and hit the inside corner.", { sets: 2, rest: 150 }),
  "first-step-steal-start": skill("10 yd", "Lead off, breathe, then cross over and burst 10 yards on your own cue.", { rest: 75 }),
  "ground-ball-shuffle": skill("5 each side", "Roll the ball off a wall or place it to your side. Shuffle over, field it low out front and set to throw."),
  "bunt-fielding-burst": skill("3 each side", "Finish your delivery without a ball, burst to a ball placed 10 yards away, field it and set to throw."),
  "cover-first-base-sprint": skill("20 yd", "Finish your delivery, sprint toward the line, then curve up it and touch the bag with your right foot."),
  "drop-step-fly-ball-run": skill("5 catches", "Throw the ball high behind you to one side. Drop step, run to the spot and catch it. Switch sides."),
  "charge-and-throw-footwork": skill("5 reps", "Place a ball 15 yards ahead. Charge it, field it on your glove side, crow hop and set to throw."),
};

/** The line under a drill's name: what to do, written so it works alone. Falls back to the library description. */
export const howTo = (slug: string | null | undefined, description?: string | null): string | null => (slug ? DRILLS[slug]?.how : undefined) ?? description ?? null;

/** Every field or court day runs in this order: fast work while fresh, tiring work last. */
export const FIELD_ORDER = ["speed", "agility", "plyo", "skill", "conditioning"] as const;
/** Speed and cutting share the first place. */
export const fieldRank = (tier: string | null | undefined): number => (tier === "speed" || tier === "agility" ? 0 : tier === "plyo" ? 1 : tier === "skill" ? 2 : 3);

// ------------------------------------------------------------------ what each position needs
/** A conditioning drill, with its own sets and rest where the sport changes them. */
type Engine = { slug: string; sets?: number; rest?: number };
type Group = "line" | "football_skill" | "basketball" | "soccer" | "keeper" | "baseball";

const e = (slug: string, sets?: number, rest?: number): Engine => ({ slug, sets, rest });
/** Conditioning that looks like the sport, best first. Anything else in the library (bikes, ropes, long runs) is only a stand-in. */
const ENGINES: Record<Group, Engine[]> = {
  // a play: about 5 seconds of work, about 30 seconds of rest
  line: [e("play-bursts"), e("bear-crawl"), e("broad-jump-burpee")],
  football_skill: [e("play-bursts"), e("repeat-sprint-30m", 6, 40), e("shuttle-intervals-15-15", 6, 30)],
  basketball: [e("court-repeat-sprints"), e("shuttle-intervals-15-15"), e("baseline-shuttle-intervals"), e("court-width-gassers")],
  soccer: [e("repeat-sprint-30m"), e("box-to-box-repeat-runs"), e("shuttle-intervals-15-15"), e("cross-field-tempo"), e("tempo-run-200")],
  // short and explosive with longer waits, like a keeper or a baseball player in a game
  keeper: [e("shuttle-intervals-15-15", 6, 45), e("burpee"), e("repeat-sprint-30m", 5, 60)],
  baseball: [e("repeat-sprint-30m", 5, 60), e("tempo-strides"), e("shuttle-intervals-15-15", 5, 45)],
};

interface PositionNeeds {
  group: Group;
  /** Preferred drills, best first. Preferences, not limits: equipment, level and injuries decide what is possible. */
  start: string[];
  top: string[];
  agility: string[];
  plyo: string[];
}
const LINE_START = ["ten-yard-acceleration", "resisted-sled-sprint", "falling-start", "push-up-start-sprint", "hill-sprint"];
const NEEDS: Record<string, PositionNeeds> = {
  "offensive-lineman": { group: "line", start: LINE_START, top: ["push-up-start-sprint", "hill-sprint", "falling-start"], agility: ["box-drill", "mirror-drill", "lateral-shuffle-and-sprint", "deceleration-stick"], plyo: ["broad-jump", "med-ball-overhead-backward-toss", "trap-bar-jump", "seated-box-jump", "jump-squat", "box-jump"] },
  linebacker: { group: "line", start: ["ten-yard-acceleration", "falling-start", "resisted-sled-sprint", "push-up-start-sprint"], top: ["twenty-yard-sprint", "curved-sprint", "forty-yard-sprint"], agility: ["lateral-shuffle-and-sprint", "y-drill-reaction", "three-cone-drill", "crossover-step-and-go", "t-drill"], plyo: ["lateral-bound", "broad-jump", "box-jump", "med-ball-overhead-backward-toss", "split-squat-jump"] },
  "wide-receiver": { group: "football_skill", start: ["ten-yard-acceleration", "falling-start", "twenty-yard-sprint"], top: ["flying-sprint-30", "forty-yard-sprint", "in-and-out-sprint"], agility: ["deceleration-stick", "zig-zag-cut-drill", "cone-shuttle-5-10-5", "three-cone-drill", "reaction-ball-drill"], plyo: ["single-leg-bound", "box-jump", "standing-triple-jump", "skips-for-height", "depth-jump"] },
  quarterback: { group: "football_skill", start: ["ten-yard-acceleration", "falling-start", "push-up-start-sprint"], top: ["twenty-yard-sprint", "build-up-sprint", "forty-yard-sprint"], agility: ["box-drill", "deceleration-stick", "w-drill", "crossover-step-and-go", "y-drill-reaction"], plyo: ["med-ball-step-behind-throw", "lateral-bound", "hop-and-stick", "broad-jump", "skater-jump"] },
  "point-guard": { group: "basketball", start: ["ten-yard-acceleration", "falling-start", "push-up-start-sprint"], top: ["half-court-flying-sprint", "full-court-sprint", "in-and-out-sprint"], agility: ["cone-shuttle-5-10-5", "zig-zag-cut-drill", "crossover-step-and-go", "reactive-cone-sprint", "lateral-shuffle-and-sprint"], plyo: ["lateral-bound", "skips-for-height", "pogo-hop", "skater-jump", "tuck-jump"] },
  "shooting-guard": { group: "basketball", start: ["twenty-yard-sprint", "ten-yard-acceleration", "falling-start"], top: ["full-court-sprint", "in-and-out-sprint", "half-court-flying-sprint"], agility: ["deceleration-stick", "t-drill", "figure-8-run", "zig-zag-cut-drill", "5-0-5-turn-drill"], plyo: ["box-jump", "jump-squat", "split-squat-jump", "depth-jump", "lateral-bound"] },
  center: { group: "basketball", start: ["ten-yard-acceleration", "band-resisted-court-sprint", "push-up-start-sprint"], top: ["full-court-sprint", "half-court-build-up-sprint", "half-court-flying-sprint"], agility: ["lateral-shuffle-and-sprint", "box-drill", "mirror-drill", "deceleration-stick", "wall-ball-reaction-drill"], plyo: ["tuck-jump", "seated-box-jump", "vertical-pogo-series", "box-jump", "jump-squat", "depth-jump"] },
  defender: { group: "soccer", start: ["falling-start", "ten-yard-acceleration", "twenty-yard-sprint"], top: ["forty-yard-sprint", "curved-sprint", "flying-sprint-30"], agility: ["w-drill", "5-0-5-turn-drill", "lateral-shuffle-and-sprint", "mirror-drill", "y-drill-reaction"], plyo: ["tuck-jump", "skater-jump", "box-jump", "jump-squat", "broad-jump"] },
  midfielder: { group: "soccer", start: ["twenty-yard-sprint", "falling-start", "ten-yard-acceleration"], top: ["curved-sprint", "in-and-out-sprint", "sprint-float-sprint", "build-up-sprint"], agility: ["figure-8-run", "zig-zag-cut-drill", "reactive-cone-sprint", "5-0-5-turn-drill", "cone-shuttle-5-10-5"], plyo: ["skater-jump", "skips-for-distance", "hop-and-stick", "pogo-hop", "lateral-hurdle-hop"] },
  forward: { group: "soccer", start: ["ten-yard-acceleration", "twenty-yard-sprint", "falling-start"], top: ["flying-sprint-30", "curved-sprint", "forty-yard-sprint"], agility: ["y-drill-reaction", "deceleration-stick", "crossover-step-and-go", "zig-zag-cut-drill", "reactive-cone-sprint"], plyo: ["standing-triple-jump", "single-leg-bound", "split-squat-jump", "box-jump", "skater-jump"] },
  goalkeeper: { group: "keeper", start: ["falling-start", "push-up-start-sprint", "ten-yard-acceleration"], top: ["ten-yard-acceleration", "twenty-yard-sprint", "push-up-start-sprint"], agility: ["reaction-ball-drill", "lateral-shuffle-and-sprint", "wall-ball-reaction-drill", "crossover-step-and-go", "box-drill"], plyo: ["lateral-bound", "jump-squat", "tuck-jump", "single-leg-box-jump", "box-jump"] },
  pitcher: { group: "baseball", start: ["ten-yard-acceleration", "push-up-start-sprint", "falling-start"], top: ["twenty-yard-sprint", "build-up-sprint", "forty-yard-sprint"], agility: ["deceleration-stick", "reaction-ball-drill", "crossover-step-and-go", "wall-ball-reaction-drill", "lateral-shuffle-and-sprint"], plyo: ["med-ball-step-behind-throw", "lateral-bound", "hop-and-stick", "broad-jump", "skater-jump"] },
  infielder: { group: "baseball", start: ["ten-yard-acceleration", "falling-start", "twenty-yard-sprint"], top: ["twenty-yard-sprint", "curved-sprint", "forty-yard-sprint"], agility: ["crossover-step-and-go", "reaction-ball-drill", "cone-shuttle-5-10-5", "lateral-shuffle-and-sprint", "wall-ball-reaction-drill"], plyo: ["skater-jump", "broad-jump", "lateral-bound", "med-ball-step-behind-throw", "split-squat-jump"] },
  outfielder: { group: "baseball", start: ["twenty-yard-sprint", "falling-start", "ten-yard-acceleration"], top: ["sixty-yard-dash", "curved-sprint", "flying-sprint-30"], agility: ["y-drill-reaction", "w-drill", "crossover-step-and-go", "three-cone-drill", "reactive-cone-sprint"], plyo: ["standing-triple-jump", "broad-jump", "single-leg-bound", "med-ball-step-behind-throw", "skips-for-distance"] },
};
const SPORT_GROUP: Record<string, Group> = { football: "football_skill", basketball: "basketball", soccer: "soccer", baseball: "baseball" };

/** Running lines is conditioning, whatever the library files it under: it never takes the place of position work. */
export const isPositionWork = (slug: string): boolean => slug !== "suicide-sprints";

interface Who { positionSlug?: string; sportSlug?: string }
const enginesFor = (w: Who): Engine[] => ENGINES[NEEDS[w.positionSlug ?? ""]?.group ?? SPORT_GROUP[w.sportSlug ?? ""] ?? "soccer"];

/** How much a position wants this drill in a slot of this kind: the generator adds it to the drill's score. */
export function positionPull(slug: string, tier: string, kind: "start" | "top" | undefined, who: Who): number {
  const drill = DRILLS[slug];
  if (tier === "conditioning") {
    const at = enginesFor(who).findIndex((x) => x.slug === slug);
    return at < 0 ? 0 : at === 0 ? 90 : 70 - at * 4;
  }
  const needs = NEEDS[who.positionSlug ?? ""];
  const list = tier === "speed" ? (kind ? needs?.[kind] : needs && [...needs.start, ...needs.top]) : tier === "agility" ? needs?.agility : tier === "plyo" ? needs?.plyo : undefined;
  const at = list?.indexOf(slug) ?? -1;
  const sameKind = kind && drill?.kind === kind ? 15 : 0;
  return at < 0 ? sameKind : 50 - at * 3 + sameKind;
}

/** Sets, dose and rest of a known drill at full volume, for this athlete's sport. */
export function drillPlan(slug: string | null | undefined, role: Attribute, who: Who = {}): { kind: DrillKind; sets: number; dose: string; rest: number | null } | null {
  const d = slug ? DRILLS[slug] : undefined;
  if (!d?.dose || role === "mobility") return null;
  const own = d.kind === "engine" ? enginesFor(who).find((x) => x.slug === slug) : undefined;
  const rest = own?.rest ?? d.rest ?? KIND_DEFAULT[d.kind].rest;
  return { kind: d.kind, sets: own?.sets ?? d.sets ?? KIND_DEFAULT[d.kind].sets, dose: d.dose, rest: rest || null };
}

/** Every drill this file asks for by name, so a test can catch a typo or a deleted drill. */
export const namedDrills = (): string[] => [...new Set([...Object.keys(DRILLS), ...Object.values(ENGINES).flat().map((x) => x.slug), ...Object.values(NEEDS).flatMap((n) => [...n.start, ...n.top, ...n.agility, ...n.plyo])])];
