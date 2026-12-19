# Generator decisions

Every judgment call made while fixing the workout generator, with the reason and what was rejected.
Newest steps at the bottom. Plan source: `workout-generator-fixes.md`.

## Setup

- **Branch.** `fix/program-generator`, cut from `main` at f180f65. One commit per step, each pushed. Not merged.
- **graphify is not installed** on this machine, so `graphify update .` was skipped for every step (the plan says to run it only if installed).
- **Baseline before any change:** 56 tests passing, lint clean, `tsc` clean.

## Step 0: audit harness

- **Where it lives.** `src/lib/program/audit.ts` (pure, no I/O: `auditProgram`, `runMatrix`, `formatCycle`), `src/lib/program/audit.test.ts` (runs inside `npm test`), `scripts/audit-programs.mjs` (prints the report and coach sheets). Chosen over a script-only harness so the checks run on every `npm test` and cannot rot.
- **Active groups.** Checks are grouped (anatomy, coverage, warmup, core, court, field). `ACTIVE_GROUPS` in `audit.ts` lists the groups `npm test` enforces; a group is switched on in the commit of the step that fixes it. The "before" report runs every group (`--groups=all`), so it shows every listed problem at once. Rejected: failing the test suite from day one (it would make every intermediate commit red) or marking the checks as expected failures (hides regressions).
- **Matrix.** 14 positions x 4 phases x 3 levels x 3 equipment profiles = 504 programs of 4 cycles each, gym and field day counts rotated through all 25 pairs of 2 to 6. Rejected: the full cross product with day counts (about 12,600 programs, minutes per run).
- **1 day per track is not tested.** The product clamps to 2 to 6 days (`MIN_TRAINING_DAYS = 2` in `schedule.ts`) and a 1-day program fails `validateProgram`'s day-count rule. Allowing 1 day would change onboarding, the pointer logic and the database constraints, which is outside this plan. The split tables still define the 1-day case for completeness.
- **Equipment profiles.** full gym (`null` = everything), dumbbells + bench, bodyweight + bands.
- **Fixture refresh.** `scripts/refresh-fixture.mjs` reads the public training content read-only through the anon key from `.env.local` (nothing is committed) and rewrites `src/lib/program/__fixtures__/content.json`, now including all 14 positions, the four phase configs and phase modifiers, and the new tag columns once they exist.
- **Untagged exercises in "before".** Before the tier column exists, `tierOf()` guesses a role from pattern and mode, so some "before" counts are rough; the warm-up part checks in particular fire everywhere because no warm-up role exists yet. They become exact once the tags land.
- **Known failure from the first run.** `validateProgram` (an existing rule) fails on 5 and 6 gym day programs: heavy upper push on consecutive days (e.g. Dumbbell Bench Press then Landmine Press). The harness found it; the split tables of step 2 replace the cause. The test is marked `todo` (reported, does not fail the run) until then, and the audit report prints the count.
