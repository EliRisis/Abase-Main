// The warm-up. One routine for the gym and one for the field or court, the same every day, so an athlete knows it by heart.
// It is shown on every session and never picked by the generator, so there is nothing to store or keep in sync.
export interface WarmupMove { name: string; dose: string; how: string }

export const GYM_WARMUP: WarmupMove[] = [
  { name: "Jumping Jacks", dose: "30 sec", how: "Easy pace, just get warm." },
  { name: "Arm Circles", dose: "10 each way", how: "Start small and make them bigger." },
  { name: "Pigeon Stretch", dose: "20 sec each side", how: "Front shin across your body, back leg long, hips square." },
  { name: "Side Lunges", dose: "6 each side", how: "Sit into one hip and keep the other leg straight." },
  { name: "Air Squats", dose: "10", how: "Heels down, chest up." },
  { name: "Glute Bridges", dose: "10", how: "Squeeze at the top for a second." },
  { name: "Push-Ups", dose: "10", how: "Drop to your knees if you need to. This isn't the workout yet." },
];

export const FIELD_WARMUP: WarmupMove[] = [
  { name: "Easy Jog", dose: "1 min", how: "Slow enough to talk." },
  { name: "High Knees", dose: "15 yd", how: "Knees to hip height, quick feet." },
  { name: "Butt Kicks", dose: "15 yd", how: "Heels up to your glutes, stay tall." },
  { name: "Frankensteins", dose: "15 yd", how: "Kick a straight leg up to the opposite hand." },
  { name: "Scoops", dose: "15 yd", how: "Heel down, toes up, and sweep your hands past your foot." },
  { name: "Open the Gate", dose: "15 yd", how: "Lift your knee and swing it out to the side." },
  { name: "Close the Gate", dose: "15 yd", how: "Lift your knee out to the side and swing it in." },
  { name: "Side Shuffle", dose: "15 yd each way", how: "Stay low and don't cross your feet." },
  { name: "A-Skips", dose: "15 yd", how: "Skip with a high knee and punch the foot down." },
  { name: "Build-Up Runs", dose: "2 × 20 yd", how: "First at 70% speed, then at 90%. Walk back." },
];

/** What the routine adds to a session's length. */
export const WARMUP_MINUTES = 5;
export const GYM_RAMP_NOTE = "Then do 2 lighter sets of your first lift before the real ones.";
