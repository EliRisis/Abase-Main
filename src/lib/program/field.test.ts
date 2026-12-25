// Step 6: field and court sessions have an anatomy: speed or agility, plyometrics within ground-contact limits, a position drill,
// at most one conditioning item, and no mobility filler.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assembleProgram, fieldSplit } from "./assembler";
import { DRILLS, fieldRank, namedDrills } from "./field";
import { auditProgram, contactsOf, makeInput, type FixtureContent } from "./audit";

const content = JSON.parse(readFileSync(new URL("./__fixtures__/content.json", import.meta.url), "utf8")) as FixtureContent;
const byId = new Map(content.exercises.map((e) => [e.id, e]));
const run = (extra: Record<string, unknown> = {}) => {
  const input = makeInput(content, { position: "Linebacker", phase: "off_season", level: "intermediate", gym: 3, field: 4, weeks: 2, ...extra });
  return { input, result: assembleProgram(input) };
};
const tier = (id: string) => byId.get(id)!.tier;

test("field days by count: no recovery day before five, one at five or six", () => {
  for (const n of [1, 2, 3, 4]) assert.ok(!fieldSplit(n).includes("recovery"), `${n} days`);
  for (const n of [5, 6]) assert.equal(fieldSplit(n).filter((t) => t === "recovery").length, 1, `${n} days`);
  for (let n = 1; n <= 6; n++) assert.equal(fieldSplit(n).length, n);
  for (const n of [3, 4, 5, 6]) {
    const t = fieldSplit(n);
    for (const need of ["speed", "agility", "conditioning"]) assert.ok(t.includes(need as never), `${n} days: ${need}`);
  }
});

test("every field day has speed or agility, plyometrics, a position drill and at most one conditioning item", () => {
  for (const field of [2, 3, 4, 5, 6]) {
    const { result } = run({ field });
    for (const d of result.days.filter((x) => x.setting === "field" && x.intensity !== "low" && x.template !== "conditioning")) {
      const tiers = d.exercises.filter((x) => x.block !== "warmup").map((x) => tier(x.exerciseId));
      assert.ok(tiers.includes("speed") || tiers.includes("agility"), `${d.title} (${field} days)`);
      assert.ok(tiers.includes("plyo"), `${d.title} (${field} days): plyo`);
      assert.ok(tiers.includes("skill"), `${d.title} (${field} days): skill`);
      assert.ok(tiers.filter((t) => t === "conditioning").length <= 1, `${d.title}: conditioning`);
    }
  }
});

test("a training session never uses mobility as filler", () => {
  const { result } = run({ field: 5 });
  for (const d of result.days.filter((x) => x.setting === "field" && x.template !== "recovery" && x.template !== "aerobic"))
    for (const x of d.exercises.filter((y) => y.block !== "warmup")) assert.notEqual(byId.get(x.exerciseId)!.pattern, "mobility", `${d.title}: ${x.name}`);
});

test("ground contacts stay inside the NSCA range for the level", () => {
  const caps = { beginner: 100, intermediate: 120, advanced: 140 } as const;
  for (const level of ["beginner", "intermediate", "advanced"] as const) {
    const { result } = run({ level, field: 4 });
    for (const d of result.days.filter((x) => x.setting === "field")) {
      const total = d.exercises.reduce((s, x) => s + (tier(x.exerciseId) === "plyo" ? contactsOf(x.sets, x.reps, byId.get(x.exerciseId)!.contactsPerRep ?? 1) : 0), 0);
      assert.ok(total <= caps[level], `${level} ${d.title}: ${total} contacts`);
    }
  }
});

test("every position has at least two position-specific drills", () => {
  for (const p of content.positions) {
    const mine = content.exercises.filter((e) => e.tier === "skill" && (e.positionScope.length === 0 || e.positionScope.includes(p.id)));
    assert.ok(mine.length >= 2, `${p.name}: ${mine.length}`);
  }
});

test("the whole field audit passes for a court and a field athlete", () => {
  for (const position of ["Point Guard", "Quarterback", "Infielder"]) {
    const { result, input } = run({ position, field: 6 });
    assert.deepEqual(auditProgram(result, input, ["field"]), [], position);
  }
});

const FIELD_TIERS = ["speed", "agility", "plyo", "skill", "conditioning"];

test("every field drill has a how-to that works for an athlete on their own", () => {
  for (const e of content.exercises.filter((x) => x.tier && FIELD_TIERS.includes(x.tier))) {
    const drill = DRILLS[e.slug];
    assert.ok(drill, `${e.name}: add it to DRILLS in field.ts`);
    assert.doesNotMatch(drill.how, /partner|teammate|coach|someone (throws|calls|passes)/i, e.name);
    assert.ok(drill.how.length <= 170, `${e.name}: ${drill.how.length} characters`);
    if (drill.kind !== "jump") assert.ok(drill.dose && /\d/.test(drill.dose) && !/^1 rep/.test(drill.dose), `${e.name}: no distance, time or count`);
  }
});

test("every drill a position asks for exists in the library", () => {
  const slugs = new Set(content.exercises.map((e) => e.slug));
  for (const s of namedDrills()) assert.ok(slugs.has(s), s);
});

test("the day runs fast work, jumps, position work, conditioning, and sprints rest at least two minutes", () => {
  for (const p of content.positions) {
    const { result } = run({ position: p.name, field: 4 });
    for (const d of result.days.filter((x) => x.setting === "field")) {
      const ranks = d.exercises.map((x) => fieldRank(tier(x.exerciseId)));
      assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), `${p.name} ${d.title}`);
      for (const x of d.exercises) if (["10-Yard Acceleration", "20-Yard Sprint", "40-Yard Sprint", "Flying 30"].includes(x.name)) assert.ok((x.restSeconds ?? 0) >= 120, x.name);
    }
  }
});

test("position work is about a third of the field sets", () => {
  let skill = 0, all = 0;
  for (const p of content.positions) for (const d of run({ position: p.name, field: 3 }).result.days.filter((x) => x.setting === "field")) for (const x of d.exercises) {
    all += x.sets;
    if (tier(x.exerciseId) === "skill") skill += x.sets;
  }
  assert.ok(skill / all >= 0.3 && skill / all <= 0.42, String(skill / all));
});

test("conditioning fits the sport", () => {
  const engines = (position: string) => new Map(run({ position, field: 4, weeks: 4 }).result.days.flatMap((d) => d.exercises).filter((x) => tier(x.exerciseId) === "conditioning").map((x) => [byId.get(x.exerciseId)!.slug, x]));
  // linemen: a few seconds of work, about 30 seconds of rest, never a long run
  for (const [slug, x] of engines("Offensive Lineman")) {
    assert.ok((x.restSeconds ?? 0) >= 30 && (x.restSeconds ?? 0) <= 45, slug);
    assert.ok(!/shuttle|gasser|tempo|run/.test(slug), slug);
  }
  assert.ok(engines("Midfielder").size > 0);
  for (const slug of engines("Pitcher").keys()) assert.ok(!/300|gasser|zone-2|fartlek|ladder/.test(slug), slug);
});

test("no two positions of one sport get the same field week", () => {
  const week = (position: string) => new Set(run({ position, field: 3, weeks: 1 }).result.days.filter((d) => d.setting === "field").flatMap((d) => d.exercises.map((x) => x.name)));
  for (const a of content.positions) for (const b of content.positions) {
    if (a.name >= b.name) continue;
    const x = week(a.name), y = week(b.name);
    const shared = [...x].filter((n) => y.has(n)).length / Math.min(x.size, y.size);
    assert.ok(shared <= 0.6, `${a.name} and ${b.name}: ${Math.round(shared * 100)}% the same`);
  }
});
