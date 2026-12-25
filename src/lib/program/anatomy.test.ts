// Step 1: gym sessions are built from blocks (primer, main, secondary, accessory, core, finisher), never padded.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assembleProgram, BALANCE_RANGE } from "./assembler";
import { REPEATABLE } from "./coverage";
import { makeInput, matrix, type FixtureContent } from "./audit";
import { fieldRank } from "./field";

const content = JSON.parse(readFileSync(new URL("./__fixtures__/content.json", import.meta.url), "utf8")) as FixtureContent;
const byId = new Map(content.exercises.map((e) => [e.id, e]));
const gymDays = (r: ReturnType<typeof assembleProgram>) => r.days.filter((d) => d.setting === "weight_room" && d.intensity !== "low");

test("a gym session is a recipe, not a pile: 6 to 10 working exercises with one main lift", () => {
  const input = makeInput(content, { position: "Linebacker", phase: "off_season", level: "intermediate", gym: 4, field: 3, weeks: 4 });
  for (const d of gymDays(assembleProgram(input))) {
    const n = (b: string) => d.exercises.filter((x) => x.block === b).length;
    const working = d.exercises.filter((x) => x.block !== "warmup" && x.block !== "primer").length;
    assert.ok(working >= 6 && working <= 10, `${d.template}: ${working} working exercises`);
    assert.equal(n("main"), 1, `${d.template} main lifts`);
    assert.ok(n("secondary") >= 1 && n("secondary") <= 3 && n("core") >= 1 && n("core") <= 3, `${d.template} blocks`);
  }
});

test("only main-tier exercises are main lifts, and a ballistic lift is never one", () => {
  for (const c of matrix(content).slice(0, 60)) {
    for (const d of gymDays(assembleProgram(c.input))) {
      for (const x of d.exercises.filter((y) => y.block === "main")) {
        const e = byId.get(x.exerciseId)!;
        assert.equal(e.tier, "main", `${c.label}: ${x.name} is a main lift but tagged ${e.tier}`);
        assert.notEqual(e.mode, "ballistic");
      }
    }
  }
});

test("accessories are never heavy compounds and never past four sets", () => {
  for (const c of matrix(content).slice(0, 60)) {
    for (const d of gymDays(assembleProgram(c.input))) {
      for (const x of d.exercises.filter((y) => y.block === "accessory")) {
        const e = byId.get(x.exerciseId)!;
        // the Copenhagen plank is a core exercise by library tag, but here it is the inner-thigh accessory
        assert.ok(["accessory", "secondary"].includes(e.tier ?? "") || e.slug === "copenhagen-plank", `${c.label}: ${x.name} (${e.tier}) as accessory`);
        assert.ok(!(e.mode === "loaded" && e.attrs.strength >= 7), `${c.label}: ${x.name} is a heavy lift`);
        assert.ok(x.sets <= 4, `${c.label}: ${x.name} ${x.sets} sets`);
      }
    }
  }
});

test("no movement appears twice in one session", () => {
  for (const c of matrix(content).slice(0, 80)) {
    for (const d of gymDays(assembleProgram(c.input))) {
      const subs = d.exercises.map((x) => byId.get(x.exerciseId)!.subPattern).filter((s): s is string => !!s && !REPEATABLE.has(s));
      assert.equal(new Set(subs).size, subs.length, `${c.label} day ${d.dayNumber}: ${subs.join(", ")}`);
    }
  }
});

test("blocks come in training order", () => {
  const order = ["primer", "main", "secondary", "accessory", "core", "finisher"];
  const input = makeInput(content, { position: "Quarterback", phase: "pre_season", level: "advanced", gym: 6, field: 4, weeks: 2 });
  for (const d of assembleProgram(input).days) {
    // a field day is ordered by what the drill is, not by block: its conditioning comes last even when it is the point of the day
    const field = d.setting === "field" && d.intensity !== "low";
    const idx = d.exercises.map((x) => (field ? fieldRank(byId.get(x.exerciseId)!.tier) : order.indexOf(x.block)));
    assert.deepEqual(idx, [...idx].sort((a, b) => a - b), `${d.setting} day ${d.dayNumber}`);
  }
});

test("a short session drops the finisher and the primer before it ever drops the main lift", () => {
  const input = makeInput(content, { position: "Linebacker", phase: "off_season", level: "intermediate", gym: 3, field: 3, weeks: 2, sessionMinutes: 30 });
  for (const d of gymDays(assembleProgram(input))) {
    assert.ok(d.exercises.some((x) => x.block === "main"), `${d.template} lost its main lift`);
    assert.ok(!d.exercises.some((x) => x.block === "finisher"), "finisher kept in a 30 minute session");
  }
});

test("balancing only moves sets inside the block ranges", () => {
  for (const c of matrix(content).slice(0, 80)) {
    const result = assembleProgram(c.input);
    for (const d of gymDays(result)) {
      if (d.deload) continue;
      for (const x of d.exercises) {
        const r = BALANCE_RANGE[x.block];
        if (r) assert.ok(x.sets >= Math.min(r[0], 2) && x.sets <= r[1], `${c.label}: ${x.name} (${x.block}) ${x.sets} sets`);
      }
    }
  }
});
