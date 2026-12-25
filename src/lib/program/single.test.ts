// Step 7: "swap this session" (buildSingleSession) uses the same anatomy, warm-ups and surface rules as a whole program.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildSingleSession } from "./assembler";
import { isArmor } from "./muscles";
import { makeInput, type FixtureContent } from "./audit";

const content = JSON.parse(readFileSync(new URL("./__fixtures__/content.json", import.meta.url), "utf8")) as FixtureContent;
const byId = new Map(content.exercises.map((e) => [e.id, e]));
const base = { week: 1, dayNumber: 1, intensity: "moderate" as const, volumePct: 100, usedElsewhere: [] as string[] };

test("a rebuilt gym session has a RAMP warm-up, a main lift and no padding", () => {
  const input = makeInput(content, { position: "Linebacker", phase: "off_season", level: "intermediate", gym: 4, field: 3, weeks: 4 });
  const day = buildSingleSession(input, { ...base, template: "lower_strength", track: "weight_room" });
  const blocks = day.exercises.map((x) => x.block);
  assert.ok(blocks.includes("main"));
  const warm = day.exercises.filter((x) => x.block === "warmup" && !isArmor(byId.get(x.exerciseId)!)).map((x) => (byId.get(x.exerciseId)!.warmupRole ?? "").split("_")[0]);
  assert.deepEqual([...new Set(warm)], ["raise", "mobilize", "activate", "potentiate"]);
  const working = day.exercises.filter((x) => x.block !== "warmup");
  assert.ok(working.length >= 5 && working.length <= 10, `${working.length} working exercises`);
});

test("a rebuilt gym session is the same kind of day, fits the time limit and keeps its arm work", () => {
  const input = { ...makeInput(content, { position: "Wide Receiver", phase: "off_season", level: "advanced", gym: 4, field: 3, weeks: 4 }), sessionMinutes: 45 };
  const day = buildSingleSession(input, { ...base, dayNumber: 4, volumePct: 60, template: "upper_strength", track: "weight_room" });
  const subs = day.exercises.map((x) => byId.get(x.exerciseId)!.subPattern);
  assert.ok(day.estMinutes <= 50, `${day.estMinutes} minutes`);
  assert.match(subs[day.exercises.findIndex((x) => x.block === "main")] ?? "", /^v_pull/, "day 4 is the pull-up day, not a copy of day 2");
  assert.ok(subs.includes("arms_biceps") && subs.includes("arms_triceps"), subs.join(", "));
});

test("a rebuilt court session never contains a drill that needs a field, and keeps its position drill", () => {
  const input = makeInput(content, { position: "Point Guard", phase: "pre_season", level: "advanced", gym: 3, field: 4, weeks: 4 });
  for (const template of ["speed", "agility", "power", "conditioning"] as const) {
    const day = buildSingleSession(input, { ...base, template, track: "field", intensity: template === "conditioning" ? "moderate" : "high" });
    for (const x of day.exercises) assert.ok((byId.get(x.exerciseId)!.surfaces ?? ["court", "field"]).includes("court"), `${template}: ${x.name}`);
    assert.ok(day.exercises.some((x) => byId.get(x.exerciseId)!.tier === "skill"), `${template}: position drill`);
  }
});
