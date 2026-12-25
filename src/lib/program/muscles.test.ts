// The 25-muscle coverage system: every muscle trained in every plan, arms in every cycle, and a check that really catches mistakes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assembleProgram, eligiblePool, type AssembleInput } from "./assembler";
import { makeInput, matrix, type FixtureContent } from "./audit";
import { checkCycle, muscleVolume, type CoverageContext, type PlanDay } from "./coverage";
import { isArmor, isThrower, MUSCLES, priorityMuscles, sessionMuscles, workOf, type Muscle } from "./muscles";

const content = JSON.parse(readFileSync(new URL("./__fixtures__/content.json", import.meta.url), "utf8")) as FixtureContent;
const byId = new Map(content.exercises.map((e) => [e.id, e]));
const gymCycles = (input: AssembleInput): PlanDay[][] => {
  const days = assembleProgram(input).days.filter((d) => d.setting === "weight_room" && d.intensity !== "low");
  return [...new Set(days.map((d) => d.weekNumber))].map((w) =>
    days.filter((d) => d.weekNumber === w).map((d): PlanDay => ({ region: "full", rows: d.exercises.map((x) => ({ e: byId.get(x.exerciseId)!, block: x.block, sets: x.sets, reps: x.reps })) })),
  );
};
const contextOf = (input: AssembleInput): CoverageContext => ({
  pool: eligiblePool(input).filter((e) => e.setting !== "field" && e.pattern !== "plyometric"),
  factor: 1,
  priority: priorityMuscles(input.positionSlug),
  rotational: input.rotational,
  thrower: isThrower(input.positionSlug),
  limit: null,
  locked: [],
});
const receiver = () => makeInput(content, { position: "Wide Receiver", phase: "off_season", level: "advanced", gym: 4, field: 3, weeks: 8, emphasis: ["power", "strength"] });

test("a receiver with a power and strength focus trains arms and shoulders every cycle", () => {
  // the reported plan: this focus used to replace the second upper day, and the block had no curls and no overhead press
  const cycles = gymCycles(receiver());
  assert.equal(cycles.length, 8);
  cycles.forEach((days, i) => {
    const { direct } = muscleVolume(days);
    for (const m of ["biceps", "triceps", "front_delts", "side_delts", "rear_delts", "forearms"] as Muscle[]) assert.ok(direct[m] >= 2, `cycle ${i + 1}: ${m} ${direct[m]} sets`);
    assert.ok(days.some((d) => d.rows.some((r) => /^v_push/.test(r.e.subPattern ?? ""))), `cycle ${i + 1}: no overhead press`);
  });
});

const VARIANTS: Record<string, Partial<AssembleInput>> = {
  "30 minute sessions": { sessionMinutes: 30 },
  "45 minute sessions with a power focus": { sessionMinutes: 45, emphasis: ["power", "strength"] },
  "a speed focus": { emphasis: ["speed", "conditioning"] },
  "a sore knee": { limitations: [{ area: "knee", side: "both" }] },
  "no equipment": { equipment: [] },
};
for (const [label, extra] of Object.entries(VARIANTS)) {
  test(`${label}: arms in every cycle, and no muscle skipped for a whole block`, () => {
    for (const c of matrix(content).filter((_, i) => i % 9 === 4)) {
      const life = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;
      const cycles = gymCycles({ ...c.input, ...extra });
      cycles.forEach((days, i) => {
        const { direct, total } = muscleVolume(days);
        assert.ok(direct.biceps > 0 && direct.triceps > 0, `${c.label} cycle ${i + 1}: biceps ${direct.biceps}, triceps ${direct.triceps}`);
        for (const m of MUSCLES) life[m] += total[m];
      });
      if (cycles.length > 0) assert.deepEqual(MUSCLES.filter((m) => life[m] === 0), [], c.label);
    }
  });
}

test("without the new exercises in the library the generator still builds and still trains arms", () => {
  const added = new Set(["neck_iso", "hip_flexor", "scap_lower", "back_extension"]);
  const base = receiver();
  const cycles = gymCycles({ ...base, exercises: base.exercises.filter((e) => !added.has(e.subPattern ?? "")) });
  for (const days of cycles) assert.ok(muscleVolume(days).direct.biceps > 0 && days.every((d) => d.rows.some((r) => r.block === "main")));
});

test("the check catches a plan that has been broken on purpose", () => {
  const input = makeInput(content, { position: "Linebacker", phase: "off_season", level: "intermediate", gym: 4, field: 3, weeks: 1 });
  const ctx = contextOf(input);
  const fresh = () => gymCycles(input)[0];
  assert.deepEqual(checkCycle(fresh(), ctx), []);
  const strip = (test: (m: Muscle) => boolean) => fresh().map((d) => ({ ...d, rows: d.rows.filter((r) => !workOf(r.e).direct.some(test)) }));
  const rules = (days: PlanDay[]) => checkCycle(days, ctx).map((i) => `${i.rule}${i.muscle ? `:${i.muscle}` : ""}`);
  for (const m of MUSCLES.filter((x) => x !== "front_delts" && x !== "lower_back")) assert.ok(rules(strip((x) => x === m)).some((r) => r.startsWith("muscle.") && r.endsWith(`:${m}`)), `missing ${m} went unnoticed`);
  assert.ok(rules(fresh().map((d) => ({ ...d, rows: d.rows.filter((r) => r.block !== "core") }))).includes("day.core"));
  assert.ok(rules(fresh().map((d) => ({ ...d, rows: d.rows.map((r) => ({ ...r, sets: r.sets * 3 })) }))).includes("day.minutes"));
  assert.ok(rules(fresh().map((d) => ({ ...d, rows: d.rows.filter((r) => !/^(h_pull|v_pull)/.test(r.e.subPattern ?? "")) }))).includes("balance.pull:mid_back"));
});

test("the line under a title lists what the exercises train, armor included and warm-ups left out", () => {
  const row = (slug: string, block: string) => { const e = content.exercises.find((x) => x.slug === slug)!; return { slug, block, subPattern: e.subPattern, muscles: e.muscles }; };
  const line = sessionMuscles([row("tibialis-raise", "warmup"), row("dumbbell-curl", "accessory"), row("push-up", "main"), { slug: "air-squat-prep", block: "warmup", muscles: ["Quads"] }]);
  assert.deepEqual(line.trains, ["Chest", "Biceps", "Shins"]);
  assert.ok(line.helps.includes("Triceps") && !line.trains.includes("Quads") && !line.helps.includes("Quads"));
});

test("every gym exercise that counts as training is mapped to a muscle", () => {
  const work = content.exercises.filter((e) => e.setting !== "field" && ["main", "secondary", "accessory", "core"].includes(e.tier ?? ""));
  assert.deepEqual(work.filter((e) => workOf(e).direct.length + workOf(e).helps.length === 0).map((e) => e.name), []);
  assert.ok(work.filter(isArmor).length >= 8);
});
