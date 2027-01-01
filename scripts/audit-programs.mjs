// Audit harness runner. Builds programs over the whole matrix, checks them like a coach, prints sample sheets.
// Usage: node --import ./scripts/ts-resolve.mjs scripts/audit-programs.mjs [--groups=all|anatomy,coverage,...] [--out=docs/file.txt]
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ACTIVE_GROUPS, ALL_GROUPS, formatCycle, runMatrix, sampleCases } from "../src/lib/program/audit.ts";
import { assembleProgram, validateProgram } from "../src/lib/program/assembler.ts";
import { matrix } from "../src/lib/program/audit.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const g = arg("groups");
const groups = g === "all" ? ALL_GROUPS : g ? g.split(",") : ACTIVE_GROUPS;
const content = JSON.parse(readFileSync(join(root, "src/lib/program/__fixtures__/content.json"), "utf8"));

const lines = [];
const out = (s = "") => lines.push(s);
out(`ABASE PROGRAM AUDIT   groups: ${groups.join(", ") || "(none)"}`);
out(`exercises in library: ${content.exercises.length}, positions: ${content.positions.length}`);
out();
const report = runMatrix(content, groups);
out(`MATRIX: ${report.programs} programs (14 positions x 4 phases x 3 levels x 3 equipment profiles, day counts rotated), 4 cycles each`);
out(`VIOLATIONS: ${report.violations.length}`);
for (const [rule, n] of Object.entries(report.byRule).sort((a, b) => b[1] - a[1])) out(`  ${String(n).padStart(6)}  ${rule}`);
out();
const firstOf = new Map();
for (const v of report.violations) if (!firstOf.has(v.rule)) firstOf.set(v.rule, v);
const validate = {};
for (const c of matrix(content)) for (const v of validateProgram(assembleProgram(c.input), c.input)) validate[v.rule] = (validate[v.rule] ?? 0) + 1;
out("EXISTING validateProgram RULES ACROSS THE MATRIX: " + (Object.keys(validate).length ? JSON.stringify(validate) : "none"));
out();
out("ONE EXAMPLE PER RULE");
for (const v of firstOf.values()) out(`  [${v.rule}] ${v.label}: ${v.detail}`);
out();
out("SAMPLE COACH SHEETS (cycle 1)");
for (const c of sampleCases(content)) {
  out("=".repeat(78));
  out(c.title);
  out("=".repeat(78));
  out(formatCycle(assembleProgram(c.input), c.input, 1));
}
const text = lines.join("\n") + "\n";
const file = arg("out");
if (file) writeFileSync(join(root, file), text);
else process.stdout.write(text);
if (report.violations.length > 0 && groups.length > 0 && !arg("out")) process.exitCode = 1;
