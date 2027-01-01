// Step 5: basketball trains on a court, everyone else on a field; drills that need more room are tagged and replaced.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assembleProgram, eligiblePool } from "./assembler";
import { auditProgram, COURT_BANNED_NAMES, makeInput, type FixtureContent } from "./audit";
import { drillDistance } from "./prescription";

const content = JSON.parse(readFileSync(new URL("./__fixtures__/content.json", import.meta.url), "utf8")) as FixtureContent;
const names = (input: ReturnType<typeof makeInput>) => new Set(assembleProgram(input).days.flatMap((d) => d.exercises.map((x) => x.name)));
const make = (position: string, extra: Record<string, unknown> = {}) => makeInput(content, { position, phase: "off_season", level: "intermediate", gym: 3, field: 5, weeks: 4, ...extra });

test("basketball positions are on a court, every other sport on a field", () => {
  for (const p of content.positions) assert.equal(p.surface, p.sport === "basketball" ? "court" : "field", p.name);
});

test("a basketball program never contains a drill that needs more than a court", () => {
  for (const position of ["Point Guard", "Center", "Shooting Guard"]) {
    for (const level of ["beginner", "advanced"] as const) {
      const input = make(position, { level });
      const bad = [...names(input)].filter((n) => COURT_BANNED_NAMES.test(n) && !/^(court|half-court|full-court)/i.test(n));
      assert.deepEqual(bad, [], `${position} ${level}`);
      assert.deepEqual(auditProgram(assembleProgram(input), input, ["court"]), []);
    }
  }
});

test("court versions of the long drills exist and are offered to basketball only", () => {
  const court = eligiblePool(make("Point Guard")).map((e) => e.name);
  for (const n of ["Full-Court Sprint", "Court Tempo Lengths", "Easy Court Laps", "Half-Court Flying Sprint"]) assert.ok(court.includes(n), n);
  const field = eligiblePool(make("Linebacker")).map((e) => e.name);
  for (const n of ["Full-Court Sprint", "Court Tempo Lengths", "Easy Court Laps"]) assert.ok(!field.includes(n), `${n} offered on a field`);
  assert.ok(field.includes("40-Yard Sprint"));
  assert.ok(!court.includes("40-Yard Sprint"));
});

test("baseball positions get base-path drills, nobody else does", () => {
  const base = ["Home-to-First Sprint", "Base-Path Lead and Break", "Round-the-Bases Turn Sprint"];
  const infield = eligiblePool(make("Infielder")).map((e) => e.name);
  for (const n of base) assert.ok(infield.includes(n), n);
  for (const other of ["Linebacker", "Point Guard", "Midfielder"]) {
    const pool = eligiblePool(make(other)).map((e) => e.name);
    for (const n of base) assert.ok(!pool.includes(n), `${other} got ${n}`);
  }
});

test("course-style court drills are prescribed as one rep", () => {
  for (const n of ["Full-Court Sprint", "Half-Court Flying Sprint", "Court Tempo Lengths", "Home-to-First Sprint"]) assert.equal(drillDistance(n), "1 rep", n);
  assert.equal(drillDistance("40-Yard Sprint"), "40 yd");
});

test("basketball sees Court everywhere a person reads, other sports see Field", async () => {
  const { sessionHint, sessionLabel, sessionShort, surfaceOfSport, surfaceWord } = await import("./surface");
  assert.equal(surfaceWord("court"), "Court");
  assert.equal(sessionShort("court").field, "Court");
  assert.equal(sessionShort("field").field, "Field");
  assert.equal(sessionLabel("court").field, "Court & Conditioning");
  assert.match(sessionHint("court").field, /court/);
  assert.doesNotMatch(sessionHint("court").field, /field|outside/i);
  assert.equal(surfaceOfSport("basketball"), "court");
  assert.equal(surfaceOfSport("football"), "field");
  assert.equal(surfaceOfSport(null), "field");
});
