// Step 3: RAMP warm-ups (Raise, Mobilize, Activate, Potentiate) for the gym; raise, dynamic, footwork and strides for field and court.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assembleProgram } from "./assembler";
import { isArmor } from "./muscles";
import { auditProgram, makeInput, type FixtureContent } from "./audit";

const content = JSON.parse(readFileSync(new URL("./__fixtures__/content.json", import.meta.url), "utf8")) as FixtureContent;
const byId = new Map(content.exercises.map((e) => [e.id, e]));
const build = (extra: Record<string, unknown> = {}, equipment = "full") =>
  makeInput(content, { position: "Linebacker", phase: "off_season", level: "intermediate", equipment, gym: 4, field: 4, weeks: 2, ...extra });
const parts = (day: { exercises: { block: string; exerciseId: string }[] }) => day.exercises.filter((x) => x.block === "warmup" && !isArmor(byId.get(x.exerciseId)!)).map((x) => (byId.get(x.exerciseId)!.warmupRole ?? "").split("_")[0]);

test("a gym warm-up is raise, mobilize, activate, potentiate in that order", () => {
  const result = assembleProgram(build());
  for (const d of result.days.filter((x) => x.setting === "weight_room" && x.intensity !== "low")) {
    const p = parts(d);
    assert.ok(p.length >= 5 && p.length <= 7, `${d.title}: ${p.length} items`);
    assert.deepEqual([...new Set(p)], ["raise", "mobilize", "activate", "potentiate"], d.title);
  }
});

test("a field warm-up has a raise, dynamic series, footwork and strides, and no static holds or core", () => {
  const result = assembleProgram(build());
  for (const d of result.days.filter((x) => x.setting === "field" && x.intensity !== "low")) {
    const p = parts(d);
    for (const need of ["raise", "dynamic", "footwork", "strides"]) assert.ok(p.includes(need), `${d.title}: ${need}`);
    assert.ok(p.length >= 6 && p.length <= 10, `${d.title}: ${p.length} items`);
  }
  for (const d of result.days)
    for (const x of d.exercises.filter((y) => y.block === "warmup" && !isArmor(byId.get(y.exerciseId)!))) {
      const e = byId.get(x.exerciseId)!;
      assert.notEqual(e.pattern, "core", x.name);
      assert.notEqual(e.mode, "hold", x.name);
    }
});

test("the main lift of a gym day carries a ramp-up note", () => {
  const result = assembleProgram(build());
  const main = result.days.find((d) => d.setting === "weight_room" && d.exercises.some((x) => x.block === "main" && x.mode === "loaded"))!.exercises.find((x) => x.block === "main")!;
  assert.match(main.rxNote ?? "", /Ramp up/);
});

test("a short session keeps one of each warm-up part", () => {
  const result = assembleProgram({ ...build(), sessionMinutes: 30 });
  for (const d of result.days.filter((x) => x.setting === "weight_room" && x.intensity !== "low")) {
    const p = parts(d);
    for (const need of ["raise", "mobilize", "activate", "potentiate"]) assert.ok(p.includes(need) || p.length === 0, `${d.title}: ${need}`);
    assert.ok(d.exercises.some((x) => x.block === "main"), "the main lift is never dropped");
  }
});

test("ladder patterns, skips and strides appear only in warm-ups", () => {
  for (const equipment of ["full", "bodyweight+bands"]) {
    const input = build({}, equipment);
    assert.deepEqual(auditProgram(assembleProgram(input), input, ["warmup"]), [], equipment);
  }
});

test("activation drills that load a flagged joint are left out", () => {
  const input = { ...build(), limitations: [{ area: "knee" as const, side: "both" as const }] };
  const result = assembleProgram(input);
  for (const d of result.days) for (const x of d.exercises.filter((y) => y.block === "warmup")) assert.ok(!byId.get(x.exerciseId)!.loadedAreas.includes("knee"), x.name);
});
