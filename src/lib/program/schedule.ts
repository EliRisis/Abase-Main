// The rolling day cycle: each track runs Day 1..N, and the pointer moves only after a day is marked completed
// (the next calendar date, or straight away with "Go to next day"). Nothing here knows about weekdays.
import type { Tables } from "../database.types";

export type Track = "weight_room" | "field";
export const TRACKS: Track[] = ["weight_room", "field"];

export const MIN_TRAINING_DAYS = 2;
export const MAX_TRAINING_DAYS = 6;
export const DEFAULT_GYM_DAYS = 3;
export const DEFAULT_FIELD_DAYS = 3;

export const clampDays = (n: number): number => Math.max(MIN_TRAINING_DAYS, Math.min(MAX_TRAINING_DAYS, Math.round(n)));

export interface Pointer {
  cycle: number;
  day: number;
  /** Date the current day was marked completed, or null while it is still to do. */
  doneOn: string | null;
}

type ProgramPointers = Pick<Tables<"user_programs">, "gym_days" | "field_days" | "gym_cycle" | "gym_day" | "gym_done_on" | "field_cycle" | "field_day" | "field_done_on">;

export const daysIn = (p: ProgramPointers, track: Track): number => (track === "field" ? p.field_days : p.gym_days) ?? DEFAULT_GYM_DAYS;

export function pointerOf(p: ProgramPointers, track: Track): Pointer {
  return track === "field" ? { cycle: p.field_cycle, day: p.field_day, doneOn: p.field_done_on } : { cycle: p.gym_cycle, day: p.gym_day, doneOn: p.gym_done_on };
}

export function pointerColumns(track: Track, p: Pointer) {
  return track === "field" ? { field_cycle: p.cycle, field_day: p.day, field_done_on: p.doneOn } : { gym_cycle: p.cycle, gym_day: p.day, gym_done_on: p.doneOn };
}

/** The day after this one: Day N is followed by Day 1 of the next cycle. */
export function nextPointer(p: Pointer, count: number): Pointer {
  return p.day >= count ? { cycle: p.cycle + 1, day: 1, doneOn: null } : { cycle: p.cycle, day: p.day + 1, doneOn: null };
}

/** A completed day gives way to the next one on the following calendar date. An unfinished day never moves. */
export const isDue = (p: Pointer, today: string): boolean => p.doneOn !== null && p.doneOn < today;

/** Is (cycle, day) before the pointer, i.e. already behind the athlete? */
export const isBehind = (cycle: number, day: number, p: Pointer): boolean => cycle < p.cycle || (cycle === p.cycle && day < p.day);

/** e.g. "Sep 27". */
export function monthDayLabel(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** Older sessions stored "Gym: " / "Field: " on the title; the room is now shown by the tab and icon instead. */
export function sessionTitle(title: string | null): string {
  return (title ?? "Session").replace(/^(Gym|Field):\s*/, "");
}
