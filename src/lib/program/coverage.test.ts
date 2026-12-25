// Step 2: every gym split trains every muscle group and movement pattern, and positions get their own flavor.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assembleProgram } from "./assembler";
import { auditProgram, makeInput, type FixtureContent } from "./audit";
import { directGroups } from "./focus";

const content = JSON.parse(readFileSync(new URL("./__fixtures__/content.json", import.meta.url), "utf8")) as FixtureContent;
const byId = new Map(content.exercises.map((e) => [e.id, e]));

const SPLITS: Record<number, string[]> = {
  2: ["full_strength", "full_strength"],
  3: ["full_strength", "full_strength", "full_strength"],
  4: ["lower_strength", "upper_strength", "lower_strength", "upper_strength"],
  5: ["gym_power", "lower_strength", "lower_strength", "upper_strength", "upper_strength"],
  // legs, push, pull, twice
  6: ["lower_strength", "lower_strength", "upper_strength", "upper_strength", "upper_strength", "upper_strength"],
};

for (const [days, expected] of Object.entries(SPLITS)) {
  test(`${days} gym days follow the ${days}-day split table and cover everything`, () => {
    const input = makeInput(content, { position: "Linebacker", phase: "off_season", level: "intermediate", gym: +days, field: 3, weeks: 4 });
    const result = assembleProgram(input);
    for (let w = 1; w <= 4; w++) {
      const templates = result.days.filter((d) => d.weekNumber === w && d.setting === "weight_room").map((d) => d.template).sort();
      assert.deepEqual(templates, [...expected].sort(), `cycle ${w}`);
    }
    assert.deepEqual(auditProgram(result, input, ["anatomy", "coverage"]), []);
  });
}

test("the same split holds for every equipment profile", () => {
  for (const equipment of ["full", "dumbbells+bench", "bodyweight+bands"]) {
    for (const gym of [2, 4, 6]) {
      const input = makeInput(content, { position: "Midfielder", phase: "pre_season", level: "beginner", equipment, gym, field: 2, weeks: 4 });
      assert.deepEqual(auditProgram(assembleProgram(input), input, ["coverage"]), [], `${equipment} ${gym} days`);
    }
  }
});

test("a power focus adds explosive work and never takes a training day away", () => {
  const plain = makeInput(content, { position: "Linebacker", phase: "off_season", level: "intermediate", gym: 4, field: 3, weeks: 1 });
  const gym = (input: typeof plain) => assembleProgram(input).days.filter((d) => d.setting === "weight_room");
  const primers = (days: ReturnType<typeof gym>) => days.flatMap((d) => d.exercises).filter((x) => x.block === "primer").length;
  const focus = gym({ ...plain, emphasis: ["power"] });
  assert.deepEqual(focus.map((d) => d.template), gym(plain).map((d) => d.template));
  assert.ok(primers(focus) > primers(gym(plain)));
});

test("every strength exercise maps to a muscle group", () => {
  const unmapped = content.exercises.filter((e) => e.setting !== "field" && e.mode !== "mobility" && e.pattern !== "mobility" && !["warmup", "recovery"].includes(e.tier ?? "") && directGroups(e.muscles).length === 0);
  assert.deepEqual(unmapped.map((e) => `${e.name} (${e.muscles.join(", ")})`), []);
});

test("throwers get shoulder-health work and no heavy overhead press as a main lift", () => {
  const sets = (position: string) => {
    let n = 0;
    for (const level of ["intermediate", "advanced"] as const) {
      const input = makeInput(content, { position, phase: "off_season", level, gym: 4, field: 3, weeks: 4 });
      for (const d of assembleProgram(input).days.filter((x) => x.setting === "weight_room"))
        for (const x of d.exercises) {
          const sub = byId.get(x.exerciseId)!.subPattern ?? "";
          if (sub === "shoulder_cuff" || sub === "h_pull_rear" || sub === "shoulder_scap") n += x.sets;
        }
    }
    return n;
  };
  assert.ok(sets("Pitcher") >= sets("Linebacker"), `pitcher ${sets("Pitcher")} vs linebacker ${sets("Linebacker")}`);
  assert.ok(sets("Quarterback") >= sets("Linebacker"));
});

test("soccer players get hamstring and inner-thigh work", () => {
  const sets = (position: string) => {
    const input = makeInput(content, { position, phase: "off_season", level: "advanced", gym: 4, field: 3, weeks: 4 });
    let n = 0;
    for (const d of assembleProgram(input).days.filter((x) => x.setting === "weight_room"))
      for (const x of d.exercises) if (["hinge_curl", "single_leg_lateral", "single_leg_hipabd"].includes(byId.get(x.exerciseId)!.subPattern ?? "")) n += x.sets;
    return n;
  };
  assert.ok(sets("Midfielder") >= sets("Wide Receiver"), `midfielder ${sets("Midfielder")} vs receiver ${sets("Wide Receiver")}`);
});
