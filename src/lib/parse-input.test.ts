// Run with `npm test` (Node's built-in test runner; no test dependency).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatTime,
  formatWeight,
  normalizeEmail,
  parseDistance,
  parseMetricValue,
  parseNumber,
  parseReps,
  parseTime,
  parseWeight,
  type Parsed,
} from "./parse-input.ts";

const value = <T,>(r: Parsed<T>) => {
  assert.equal(r.ok, true, r.ok ? "" : r.error);
  return r.ok ? r.value : undefined;
};
const fails = <T,>(r: Parsed<T>) => assert.equal(r.ok, false);

describe("parseNumber", () => {
  it("reads plain, padded, decimal-comma and thousands input", () => {
    assert.equal(parseNumber("185"), 185);
    assert.equal(parseNumber(" 185 "), 185);
    assert.equal(parseNumber("185.5"), 185.5);
    assert.equal(parseNumber("185,5"), 185.5);
    assert.equal(parseNumber("1,250"), 1250);
    assert.equal(parseNumber(".5"), 0.5);
  });
  it("rejects text", () => {
    assert.equal(parseNumber(""), null);
    assert.equal(parseNumber("abc"), null);
    assert.equal(parseNumber("18a5"), null);
  });
});

describe("parseWeight", () => {
  it("accepts every way of writing the athlete's own unit", () => {
    for (const s of ["185", " 185 ", "185lb", "185 lbs", "185 pounds", "185#"]) assert.equal(value(parseWeight(s, "lb")), 185, s);
    assert.equal(value(parseWeight("185.5", "lb")), 185.5);
    assert.equal(value(parseWeight("185,5", "lb")), 185.5);
    assert.equal(value(parseWeight("100 kg", "kg")), 100);
  });
  it("converts the other unit and says so", () => {
    const r = parseWeight("84kg", "lb");
    assert.ok(r.ok);
    assert.equal(r.value, 185);
    assert.equal(r.hint, "Converted 84 kg to 185 lb");
    const back = parseWeight("225 lb", "kg");
    assert.ok(back.ok);
    assert.equal(back.value, 102);
    assert.equal(back.hint, "Converted 225 lb to 102 kg");
  });
  it("rejects zero, negatives, empty and junk with a message", () => {
    for (const s of ["0", "-185", "", "heavy", "185 stone"]) {
      const r = parseWeight(s, "lb");
      assert.equal(r.ok, false, s);
      if (!r.ok) assert.ok(r.error.length > 0);
    }
  });
  it("formats cleanly", () => {
    assert.equal(formatWeight(185, "lb"), "185 lb");
    assert.equal(formatWeight(102.5, "kg"), "102.5 kg");
  });
});

describe("parseTime", () => {
  it("accepts seconds in every common form", () => {
    for (const s of ["4.62", "4.62s", "4.62 s", "4.62 sec", "0:04.62", ":04.62", "4,62"]) assert.equal(value(parseTime(s)), 4.62, s);
  });
  it("accepts minutes", () => {
    assert.equal(value(parseTime("1:05.30")), 65.3);
    assert.equal(value(parseTime("7:30")), 450);
  });
  it("rejects bad times", () => {
    fails(parseTime(""));
    fails(parseTime("0"));
    fails(parseTime("-4.6"));
    fails(parseTime("1:75"));
    fails(parseTime("fast"));
  });
  it("formats under and over a minute", () => {
    assert.equal(formatTime(4.62), "4.62 s");
    assert.equal(formatTime(65.3), "1:05.30");
    assert.equal(formatTime(450), "7:30.00");
  });
});

describe("parseReps", () => {
  it("accepts whole reps", () => {
    for (const s of ["8", " 8 ", "8 reps", "8 rep", "8x"]) assert.equal(value(parseReps(s)), 8, s);
  });
  it("rejects fractions, zero and junk", () => {
    fails(parseReps("8.5"));
    fails(parseReps("0"));
    fails(parseReps("-3"));
    fails(parseReps("lots"));
  });
});

describe("parseDistance", () => {
  it("accepts yards", () => {
    for (const s of ["40", "40yd", "40 yd", "40 yards", "40 yds"]) assert.equal(value(parseDistance(s)), 40, s);
  });
  it("converts meters", () => {
    const r = parseDistance("30m");
    assert.ok(r.ok);
    assert.equal(r.value, 32.8);
    assert.equal(r.hint, "Converted 30 m to 32.8 yd");
  });
  it("rejects bad distances", () => {
    fails(parseDistance("0"));
    fails(parseDistance("40 miles"));
  });
});

describe("parseMetricValue", () => {
  it("routes by unit", () => {
    assert.equal(value(parseMetricValue("4.55s", "sec")), 4.55);
    assert.equal(value(parseMetricValue("7:30", "sec")), 450);
    assert.equal(value(parseMetricValue("315 lbs", "lb")), 315);
    assert.equal(value(parseMetricValue("12 reps", "reps")), 12);
    assert.equal(value(parseMetricValue('32.5 in', "in")), 32.5);
    assert.equal(value(parseMetricValue("88mph", "mph")), 88);
    fails(parseMetricValue("88 kph", "mph"));
  });
});

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    assert.equal(normalizeEmail("  Eli@Example.COM "), "eli@example.com");
  });
});
