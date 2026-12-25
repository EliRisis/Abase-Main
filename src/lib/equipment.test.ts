import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Constants } from "./database.types.generated";
import { loadKind } from "./equipment";

const { exercises } = JSON.parse(readFileSync(new URL("./program/__fixtures__/content.json", import.meta.url), "utf8")) as {
  exercises: { name: string; mode: string; requires: string[]; setting: string; loadedAreas: string[] }[];
};
const kindOf = (name: string) => {
  const e = exercises.find((x) => x.name === name);
  assert.ok(e, name);
  return loadKind(e.mode, e.requires);
};

test("only true bodyweight exercises are called bodyweight", () => {
  for (const n of ["Chest-Supported Dumbbell Row", "Back Squat", "Lat Pulldown", "Leg Press", "Box Step-Up", "Farmer's Carry", "Sled Push", "Cuban Press"]) assert.equal(kindOf(n), "weight", n);
  for (const n of ["Band Curl", "Band External Rotation", "Spanish Squat"]) assert.equal(kindOf(n), "band", n);
  for (const n of ["Chin-Up", "Push-Up", "Inverted Row", "Plank", "Parallel Bar Dip", "Ab Wheel Rollout"]) assert.equal(kindOf(n), "bodyweight", n);
  assert.equal(kindOf("Air Bike Raise"), null);
});

test("nothing named after a weight is called bodyweight", () => {
  const wrong = exercises.filter((e) => /dumbbell|barbell|kettlebell|cable|machine|landmine|trap bar|medicine ball|med ball/i.test(e.name) && loadKind(e.mode, e.requires) !== "weight");
  assert.deepEqual(wrong.map((e) => e.name), []);
});

test("every stressed body area is one the database knows, so go-easy flags work", () => {
  const known = new Set<string>(Constants.public.Enums.limitation_body_area);
  assert.deepEqual(exercises.filter((e) => e.loadedAreas.some((a) => !known.has(a))).map((e) => e.name), []);
});
