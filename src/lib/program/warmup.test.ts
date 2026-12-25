// The warm-up is one fixed routine per track. The generator never picks warm-up drills.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assembleProgram } from "./assembler";
import { auditProgram, makeInput, type FixtureContent } from "./audit";
import { FIELD_WARMUP, GYM_WARMUP } from "./warmup";

const content = JSON.parse(readFileSync(new URL("./__fixtures__/content.json", import.meta.url), "utf8")) as FixtureContent;
const build = (extra: Record<string, unknown> = {}, equipment = "full") =>
  makeInput(content, { position: "Linebacker", phase: "off_season", level: "intermediate", equipment, gym: 4, field: 4, weeks: 2, ...extra });

test("each track has one short routine with a dose and a cue for every move", () => {
  for (const moves of [GYM_WARMUP, FIELD_WARMUP]) {
    assert.ok(moves.length >= 6 && moves.length <= 10);
    assert.equal(new Set(moves.map((m) => m.name)).size, moves.length);
    for (const m of moves) assert.ok(m.dose && m.how, m.name);
  }
});

test("no session contains warm-up drills, ladders, skips or strides", () => {
  for (const equipment of ["full", "bodyweight+bands"]) {
    const input = build({}, equipment);
    const result = assembleProgram(input);
    assert.ok(result.days.every((d) => d.exercises.every((x) => x.block !== "warmup")));
    assert.deepEqual(auditProgram(result, input, ["warmup"]), [], equipment);
  }
});

test("the main lift of a gym day carries a ramp-up note", () => {
  const main = assembleProgram(build()).days.filter((d) => d.setting === "weight_room").flatMap((d) => d.exercises).find((x) => x.block === "main" && x.mode === "loaded")!;
  assert.match(main.rxNote ?? "", /Ramp up/);
});

test("a short session keeps its main lift", () => {
  for (const d of assembleProgram({ ...build(), sessionMinutes: 30 }).days.filter((x) => x.setting === "weight_room" && x.intensity !== "low")) assert.ok(d.exercises.some((x) => x.block === "main"), d.title);
});
