# Day cycle, Today screen and exercise volume: design

Date: 2026-12-09. Status: approved with the owner's change to the day rule.

## Intent

Weekday scheduling goes away. Training becomes a rolling Day 1, Day 2, ... Day N cycle, with gym and field tracked separately. Today shows one day only. Workouts get fuller and better balanced. No old weekday code, column or screen is left behind.

## Decided by the owner

1. Day N moves forward only after the athlete marks the workout completed. Every day has a "Workout completed" button at the bottom (finishing a logged session counts too). Today then shows a "Workout completed" screen over the blurred workout, with a "Go to next day" button. Otherwise the next day appears on the next calendar date. An unmarked workout stays up, however many dates pass.
2. After the last Day N comes Day 1.
3. Gym and field each have their own day count, chosen separately in onboarding, and their own pointer.
4. Today is a single day view. Arrows or swipe browse neighbouring days read only. Only the Program tab shows the whole plan.
5. Days get more exercises and every major muscle group gets about equal volume over a cycle.
6. The field library grows a lot. Each day shows a focus label derived from what is in it.
7. Weekday code, columns and UI are removed, not left unused.

## Goals

- One scheduling system.
- Logged history, weights and personal bests survive.
- A fresh account and an existing account behave the same after upgrade.

## Not goals

- No makeup, streak or penalty logic.
- No new runtime dependencies.
- No redesign of logging, metrics or Progress beyond what the new model forces.

## Constraints

- Database changes only in new migrations. The live database is shared with local development, and the deployed app reads the old columns until the new code ships.
- No em dashes anywhere. No secrets in the public repo.

## Approaches

| | How | Trade-off |
|---|---|---|
| **A (chosen)** | Keep the block tables. `day_number` means Day N within a track, `week_number` means cycle number, and the program stores a pointer per track. | Smallest change. Logging, history, swaps and progressive overload keep working. |
| B | Store one cycle per track and compute deloads and progression when shown. | Less data, but rewrites logging, history and swaps. |
| C | Compute the pointer from a table of login dates. | Changing the day count would silently move the athlete. |

The owner left the how to the builder, so A is the builder's pick.

## Builder's calls (check these)

### The pointer
- Stored on the program, per track: day count, current cycle, current day, and the date it was completed.
- Database functions complete, undo and advance it, so two tabs cannot advance twice. The date is the athlete's own time zone.
- "Workout completed" without logged sets still records a completed session, so history and readiness see it. The completed screen has "Undo" for mis-taps.
- Day counts are 2 to 6 for each track.

### Cycles and lighter cycles
- Every 4th cycle in most seasons is lighter.
- The program never ends: more cycles are built ahead as the athlete gets near the last one. There is no "block finished" screen. "New block" stays for changing things.

### Games, practices and target date
- These stay real dates. They are applied to whichever day is up when it is shown and started: fewer sets and a note, or "Game day: no training".
- A target date within 7 days tapers the same way. Further out, it shapes the block when the block is built.

### Today
- Gym and Field tabs stay, since the tracks are independent. Each reads "Day 2 of 3" and "Today: Back and Chest".
- Browsing another day hides Start, logging and swap.
- The readiness check-in stays. The week strip and the "whole block" link go.

### Program tab
- Lists Day 1 to N for the current cycle for each track, with later cycles behind "show more". The week strip and "Edit days" go. Day counts change in "Adjust program".

### Focus label
- Gym: the two muscle groups with the most working sets (warm-ups ignored), or "Full Body" when nothing stands out.
- Field: the two top qualities, for example "Linear Speed and Mobility".
- The same helper writes the day title, so history and Progress match.

### Volume and balance
- Major groups: chest, back, shoulders, arms, quads, hamstrings, glutes, core.
- Gym days: about 10 to 11 exercises. Field days: about 9 to 10.
- Over a gym cycle, each major group gets between 70% and 130% of the average sets. A test checks this for every day count from 2 to 6. Where equipment or an injury flag makes it impossible, the program says so.
- Accessory slots are filled toward whichever group is furthest behind.
- Session length choices become 30, 45 or Full (about 75 minutes). A saved 60 becomes Full.
- Add roughly 20 upper body and arm accessories, since those groups are thin, and roughly 40 field drills across sprint mechanics, change of direction, jumps and throws, conditioning and mobility. Each is tagged like existing exercises and has a short description, with no video.

### Modules
- A module's workouts become Day 1, 2, 3 in their existing order. The next one not completed is up. The admin schedule editor says Day 1 to 7 instead of weekday names.

### Existing accounts and the database
- First migration (adds only): pointer columns, new functions, new exercises. Safe while the old app is live.
- Existing active programs are rebuilt into the new shape the first time they are opened. The old one is archived, with its logs.
- Second migration, after the new code is live and only with the owner's go-ahead: drop `training_days` from profiles and programs, and `set_training_days` with its helper. This cannot be undone.
- Archived programs lose weekday names in history and show Day N.

## How we know it works

- Checks for the advance rule: not completed, completed same date, completed next date, manual next day, wrap at the end of a cycle.
- Tests for balance and exercise counts across day counts, equipment levels and session lengths.
- `npm run build`, `npm run lint`, `npm test` pass.
- A walk through onboarding, Today, Program and one logged session in the browser.
- A search finds no weekday scheduling left in the app.
