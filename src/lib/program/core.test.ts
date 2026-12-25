// Step 4: the trunk is trained in several ways, once per category per day, with rotational power for rotational positions.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assembleProgram } from "./assembler";
import { auditProgram, makeInput, type FixtureContent } from "./audit";

const content = JSON.parse(readFileSync(new URL("./__fixtures__/content.json", import.meta.url), "utf8")) as FixtureContent;
const byId = new Map(content.exercises.map((e) => [e.id, e]));
const run = (extra: Record<string, unknown> = {}) => {
  const input = makeInput(content, { position: "Infielder", phase: "off_season", level: "intermediate", equipment: "full", gym: 3, field: 3, weeks: 2, ...extra });
  return { input, result: assembleProgram(input) };
};

test("every core-tier exercise has a category", () => {
  const missing = content.exercises.filter((e) => e.tier === "core" && !e.coreCategory).map((e) => e.name);
  assert.deepEqual(missing, []);
});

test("a gym day has one or two core exercises from different categories", () => {
  const { result } = run();
  for (const d of result.days.filter((x) => x.setting === "weight_room" && x.intensity !== "low")) {
    const cats = d.exercises.filter((x) => x.block === "core").map((x) => byId.get(x.exerciseId)!.coreCategory);
    assert.ok(cats.length >= 1 && cats.length <= 2, `${d.title}: ${cats.length}`);
    assert.equal(new Set(cats).size, cats.length, `${d.title}: ${cats.join(", ")}`);
  }
});

test("a cycle covers at least three core categories, even with only two gym days", () => {
  for (const gym of [2, 3, 4]) {
    const { result } = run({ gym });
    const cats = new Set(result.days.filter((d) => d.weekNumber === 1 && d.setting === "weight_room").flatMap((d) => d.exercises.filter((x) => x.block === "core").map((x) => byId.get(x.exerciseId)!.coreCategory)));
    assert.ok(cats.size >= 3, `${gym} gym days: ${[...cats].join(", ")}`);
  }
});

test("rotational positions get rotational power every cycle, other positions never do", () => {
  const rot = run({ position: "Infielder" });
  assert.equal(rot.input.rotational, true);
  for (const w of [1, 2]) {
    const has = rot.result.days.filter((d) => d.weekNumber === w).some((d) => d.exercises.some((x) => byId.get(x.exerciseId)!.coreCategory === "rotational_power"));
    assert.ok(has, `cycle ${w}`);
  }
  const flat = run({ position: "Offensive Lineman" });
  assert.equal(flat.input.rotational, false);
  assert.ok(!flat.result.days.some((d) => d.exercises.some((x) => byId.get(x.exerciseId)!.coreCategory === "rotational_power")));
});

test("a field day has at most one athletic core item, and no warm-up is core work", () => {
  const { result, input } = run({ gym: 2, field: 5 });
  assert.deepEqual(auditProgram(result, input, ["core"]), []);
});

test("the whole matrix passes the core audit", () => {
  const { result, input } = run({ equipment: "bodyweight+bands" });
  assert.deepEqual(auditProgram(result, input, ["core"]), []);
});
