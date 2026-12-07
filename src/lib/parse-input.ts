// Accept messy input, show clean output (Postel's law). Every numeric field an athlete types into goes
// through here: weights, times, reps, distances and test results. Pure functions, no React, so they
// run in the browser, on the server and under `node --test`.

export type WeightUnit = "lb" | "kg";
export type DistanceUnit = "yd" | "m";

export type Parsed<T> =
  | { ok: true; value: T; /** One-line note when the input was converted, e.g. "Converted 84 kg to 185 lb". */ hint?: string }
  | { ok: false; error: string };

const KG_PER_LB = 0.45359237;
const M_PER_YD = 0.9144;

/** "185" " 185.5 " "185,5" "1,250" -> number. Returns null if it isn't a plain number. */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/\s+/g, "");
  if (s === "") return null;
  // "1,250" is thousands; "185,5" / "4,62" is a decimal comma.
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  else if (/^-?\d*,\d+$/.test(s)) s = s.replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Splits "185 lbs" into ["185", "lbs"]; the unit part is lowercased and may be empty. */
function splitUnit(raw: string): [string, string] {
  const m = raw.trim().match(/^([-+]?[\d.,\s]*\d[\d.,]*|[-+]?\.\d+)\s*([a-z]*)\.?$/i);
  return m ? [m[1], m[2].toLowerCase()] : [raw.trim(), ""];
}

const round = (n: number, step: number) => Math.round(n / step) * step;
const trim0 = (n: number) => Number(n.toFixed(2)).toString();

const LB_WORDS = new Set(["lb", "lbs", "pound", "pounds", "#"]);
const KG_WORDS = new Set(["kg", "kgs", "kilo", "kilos", "kilogram", "kilograms"]);

/**
 * A weight in the athlete's unit. Accepts `185`, ` 185 `, `185lb`, `185 lbs`, `185.5`, `185,5`.
 * Typing the other unit converts it (rounded to the nearest 0.5) and returns a hint.
 */
export function parseWeight(raw: string, unit: WeightUnit): Parsed<number> {
  const [numPart, unitPart] = splitUnit(raw.replace(/#$/, " lb"));
  if (raw.trim() === "") return { ok: false, error: "Enter a weight." };
  const n = parseNumber(numPart);
  const typed: WeightUnit | null = unitPart === "" ? unit : LB_WORDS.has(unitPart) ? "lb" : KG_WORDS.has(unitPart) ? "kg" : null;
  if (n === null || typed === null) return { ok: false, error: `Enter a weight in ${unit}, like 185.` };
  if (n <= 0) return { ok: false, error: "Weight has to be more than 0." };
  if (typed === unit) return { ok: true, value: n };
  const converted = round(typed === "kg" ? n / KG_PER_LB : n * KG_PER_LB, 0.5);
  return { ok: true, value: converted, hint: `Converted ${trim0(n)} ${typed} to ${trim0(converted)} ${unit}` };
}

export function formatWeight(value: number, unit: WeightUnit): string {
  return `${trim0(value)} ${unit}`;
}

/**
 * A time in seconds. Accepts `4.62`, `4.62s`, `4.62 sec`, `4,62`, `0:04.62`, `:04.62`, `1:05.30`, `7:30`.
 * Stored to the hundredth.
 */
export function parseTime(raw: string): Parsed<number> {
  const s = raw.trim().toLowerCase().replace(/\s*(s|sec|secs|second|seconds)\.?$/, "");
  if (s === "") return { ok: false, error: "Enter a time." };
  let seconds: number | null;
  const clock = s.match(/^(\d*):(\d{1,2}(?:[.,]\d+)?)$/);
  if (clock) {
    const mins = clock[1] === "" ? 0 : Number(clock[1]);
    const secs = parseNumber(clock[2]);
    seconds = secs === null || secs >= 60 ? null : mins * 60 + secs;
  } else {
    seconds = parseNumber(s);
  }
  if (seconds === null) return { ok: false, error: "Enter a time like 4.62 or 1:05.30." };
  if (seconds <= 0) return { ok: false, error: "Time has to be more than 0." };
  return { ok: true, value: Math.round(seconds * 100) / 100 };
}

/** `4.62 s` under a minute, `1:05.30` from a minute up. */
export function formatTime(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(2)} s`;
  const m = Math.floor(seconds / 60);
  const rest = seconds - m * 60;
  return `${m}:${rest.toFixed(2).padStart(5, "0")}`;
}

/** Whole reps. Accepts `8`, ` 8 `, `8 reps`, `8 rep`, `8x`. */
export function parseReps(raw: string): Parsed<number> {
  const s = raw.trim().toLowerCase().replace(/\s*(reps?|x)\.?$/, "");
  if (s === "") return { ok: false, error: "Enter the reps." };
  const n = parseNumber(s);
  if (n === null || !Number.isInteger(n)) return { ok: false, error: "Reps are a whole number, like 8." };
  if (n <= 0) return { ok: false, error: "Reps have to be more than 0." };
  return { ok: true, value: n };
}

const YD_WORDS = new Set(["yd", "yds", "yard", "yards"]);
const M_WORDS = new Set(["m", "meter", "meters", "metre", "metres"]);

/** A distance in `unit`. Accepts `40`, `40yd`, `40 yards`; `40m` converts to yards (and back). */
export function parseDistance(raw: string, unit: DistanceUnit = "yd"): Parsed<number> {
  const [numPart, unitPart] = splitUnit(raw);
  if (raw.trim() === "") return { ok: false, error: "Enter a distance." };
  const n = parseNumber(numPart);
  const typed: DistanceUnit | null = unitPart === "" ? unit : YD_WORDS.has(unitPart) ? "yd" : M_WORDS.has(unitPart) ? "m" : null;
  if (n === null || typed === null) return { ok: false, error: `Enter a distance in ${unit}, like 40.` };
  if (n <= 0) return { ok: false, error: "Distance has to be more than 0." };
  if (typed === unit) return { ok: true, value: n };
  const converted = Math.round((typed === "m" ? n / M_PER_YD : n * M_PER_YD) * 10) / 10;
  return { ok: true, value: converted, hint: `Converted ${trim0(n)} ${typed} to ${trim0(converted)} ${unit}` };
}

/** A plain positive measurement with an optional matching unit suffix ("32 in", "88mph"). */
export function parseMeasure(raw: string, unit: string): Parsed<number> {
  const [numPart, unitPart] = splitUnit(raw);
  if (raw.trim() === "") return { ok: false, error: "Enter a value." };
  const n = parseNumber(numPart);
  const unitOk = unitPart === "" || unitPart === unit.toLowerCase() || (unit === "in" && ["inch", "inches", '"'].includes(unitPart));
  if (n === null || !unitOk) return { ok: false, error: `Enter a number in ${unit}.` };
  if (n <= 0) return { ok: false, error: "It has to be more than 0." };
  return { ok: true, value: n };
}

/** A test result in a metric's unit: seconds take times, lb takes weights, reps take reps. */
export function parseMetricValue(raw: string, unit: string): Parsed<number> {
  if (unit === "sec") return parseTime(raw);
  if (unit === "lb" || unit === "kg") return parseWeight(raw, unit);
  if (unit === "reps") return parseReps(raw);
  if (unit === "yd" || unit === "m") return parseDistance(raw, unit);
  return parseMeasure(raw, unit);
}

/** Emails are compared lowercased and without stray spaces. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}
