import assert from "node:assert/strict";
import { test } from "node:test";
import { extendRest, GO_MS, startRest, viewRest } from "./rest-timer";

test("rest counts down from the real clock, so time away from the app counts", () => {
  const r = startRest("a", 90, 1000);
  assert.deepEqual(viewRest(r, 1000), { phase: "rest", secondsLeft: 90, fraction: 1 });
  assert.deepEqual(viewRest(r, 1000 + 60_000), { phase: "rest", secondsLeft: 30, fraction: 30 / 90 });
  assert.equal(viewRest(r, 1000 + 90_000).phase, "go");
  assert.equal(viewRest(r, 1000 + 90_000 + GO_MS).phase, "done");
});

test("+30 seconds adds to what is left, or starts a fresh 30 when time is up", () => {
  const r = startRest("a", 60, 0);
  assert.deepEqual(viewRest(extendRest(r, 20_000), 20_000), { phase: "rest", secondsLeft: 70, fraction: 70 / 90 });
  assert.deepEqual(viewRest(extendRest(r, 62_000), 62_000), { phase: "rest", secondsLeft: 30, fraction: 1 });
});
