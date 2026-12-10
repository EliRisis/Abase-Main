import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assembleProgram, BALANCE_BAND, validateProgram, type AssembleInput } from "./assembler";
import { focusLabel, groupVolume, MUSCLE_GROUPS } from "./focus";
import { drillDistance, prescribe } from "./prescription";
import { isBehind, isDue, nextPointer } from "./schedule";

const content = JSON.parse(readFileSync(new URL("./__fixtures__/content.json", import.meta.url), "utf8"));
const byId = new Map<string, { muscles: string[] }>(content.exercises.map((e: { id: string; muscles: string[] }) => [e.id, e]));

const input = (over: Partial<AssembleInput>): AssembleInput => ({
  positionId: content.position.id,
  rotational: content.position.rotational,
  phase: content.phase,
  level: "intermediate",
  base: content.position.base,
  phaseModifiers: {},
  emphasis: [],
  plateau: [],
  config: content.config,
  exercises: content.exercises,
  limitations: [],
  events: [],
  notes: {},
  startDate: "2026-01-05",
  target: null,
  equipmentAccess: "full_gym",
  ...over,
});

test("an unfinished day never moves", () => {
  assert.equal(isDue({ cycle: 1, day: 1, doneOn: null }, "2026-03-01"), false);
});

test("a completed day moves on the next date, not the same one", () => {
  assert.equal(isDue({ cycle: 1, day: 1, doneOn: "2026-03-01" }, "2026-03-01"), false);
  assert.equal(isDue({ cycle: 1, day: 1, doneOn: "2026-03-01" }, "2026-03-02"), true);
});

test("after the last day comes Day 1 of the next cycle", () => {
  assert.deepEqual(nextPointer({ cycle: 1, day: 2, doneOn: "x" }, 3), { cycle: 1, day: 3, doneOn: null });
  assert.deepEqual(nextPointer({ cycle: 1, day: 3, doneOn: "x" }, 3), { cycle: 2, day: 1, doneOn: null });
  assert.equal(isBehind(1, 3, { cycle: 2, day: 1, doneOn: null }), true);
  assert.equal(isBehind(2, 1, { cycle: 2, day: 1, doneOn: null }), false);
});

for (const gym of [2, 3, 4, 5, 6]) {
  for (const field of [2, 4, 6]) {
    test(`${gym} gym and ${field} field days: full, complete cycles`, () => {
      const cfg = input({ days: { weight_room: gym, field } });
      const result = assembleProgram(cfg);
      for (let w = 1; w <= result.weeks; w++) {
        for (const [track, n] of [["weight_room", gym], ["field", field]] as const) {
          const days = result.days.filter((d) => d.weekNumber === w && d.setting === track);
          assert.deepEqual(days.map((d) => d.dayNumber), Array.from({ length: n }, (_, i) => i + 1));
          for (const d of days) if (d.intensity !== "low") assert.ok(d.exercises.length >= 9, `${track} day ${d.dayNumber} of cycle ${w}: ${d.exercises.length} exercises`);
        }
      }
      const wrong = validateProgram(result, cfg).filter((v) => ["day-count", "setting-mismatch", "wrong-track", "empty-session", "equipment", "level"].includes(v.rule));
      assert.deepEqual(wrong, []);
    });
  }

  test(`${gym} gym days: muscle groups are balanced over a cycle`, () => {
    const result = assembleProgram(input({ days: { weight_room: gym, field: 3 } }));
    const days = result.days.filter((d) => d.weekNumber === 1 && d.setting === "weight_room" && d.intensity !== "low");
    const volume = groupVolume(days.flatMap((d) => d.exercises.filter((x) => x.block !== "warmup").map((x) => ({ muscles: byId.get(x.exerciseId)!.muscles, sets: x.sets }))));
    const mean = MUSCLE_GROUPS.reduce((s, g) => s + volume[g], 0) / MUSCLE_GROUPS.length;
    const off = MUSCLE_GROUPS.filter((g) => volume[g] < mean * BALANCE_BAND.low || volume[g] > mean * BALANCE_BAND.high).map((g) => `${g} ${volume[g]} (mean ${mean.toFixed(1)})`);
    assert.deepEqual(off, []);
  });
}

test("a short session limit is respected", () => {
  const result = assembleProgram(input({ days: { weight_room: 3, field: 3 }, sessionMinutes: 45 }));
  for (const d of result.days) assert.ok(d.estMinutes <= 55, `${d.setting} ~${d.estMinutes} min`);
});

test("focus labels come from the exercises", () => {
  const row = (muscles: string[], role: "strength" | "speed" | "mobility", sets: number) => ({ muscles, role, block: "main", sets });
  assert.equal(focusLabel("weight_room", [row(["Back"], "strength", 6), row(["Chest"], "strength", 5), row(["Core"], "strength", 1)]), "Back and Chest");
  assert.equal(focusLabel("field", [row([], "speed", 6), row([], "mobility", 3)]), "Linear Speed and Mobility");
});

test("no gym day is a pile of core work", () => {
  for (const gym of [2, 3, 4, 5, 6]) {
    const result = assembleProgram(input({ days: { weight_room: gym, field: 3 } }));
    for (const d of result.days.filter((x) => x.setting === "weight_room" && x.intensity !== "low")) {
      const core = d.exercises.filter((x) => content.exercises.find((e: { id: string }) => e.id === x.exerciseId).pattern === "core");
      assert.ok(core.length <= 3, `${gym} days, day ${d.dayNumber}: ${core.length} core exercises`);
    }
  }
});

test("drills show their own distance", () => {
  assert.equal(drillDistance("10-Yard Acceleration"), "10 yd");
  assert.equal(drillDistance("40-Yard Sprint"), "40 yd");
  assert.equal(drillDistance("200-Meter Tempo Run"), "200 m");
  assert.equal(drillDistance("Flying 30"), "30 yd");
  for (const course of ["T-Drill", "3-Cone L-Drill", "Cone Shuttle (5-10-5)", "Ladder In-Out", "Box Drill", "Gasser Sprints"]) assert.equal(drillDistance(course), "1 rep", course);
  for (const plain of ["A-Skip", "Carioca", "Hill Sprint", "Farmer's Carry", "Sled Push"]) assert.equal(drillDistance(plain), null, plain);
  const ctx = { intensity: "high", volumePct: 100, level: "intermediate", block: "main" } as const;
  assert.equal(prescribe({ mode: "drill", name: "40-Yard Sprint" }, "speed", ctx).reps, "40 yd");
  assert.equal(prescribe({ mode: "drill", name: "300-Yard Shuttle" }, "conditioning", ctx).sets, 3);
});
