"use client";

import { Segmented } from "@/components/ui/segmented";
import { surfaceWord, type Surface } from "@/lib/program/surface";
import { MAX_TRAINING_DAYS, MIN_TRAINING_DAYS } from "@/lib/program/schedule";

const COUNTS = Array.from({ length: MAX_TRAINING_DAYS - MIN_TRAINING_DAYS + 1 }, (_, i) => MIN_TRAINING_DAYS + i);
const OPTIONS = COUNTS.map((n) => ({ value: n, label: String(n) }));

/** Gym and field are separate cycles, so they are asked separately. Emits `gymDays` and `fieldDays`. */
export function DaysPerWeek({ gym, field, onGym, onField, surface = "field" }: { gym: number; field: number; onGym: (n: number) => void; onField: (n: number) => void; surface?: Surface }) {
  const word = surfaceWord(surface);
  return (
    <div className="flex flex-col gap-section">
      <Segmented label="Gym days a week" value={gym} onChange={onGym} options={OPTIONS} />
      <Segmented label={`${word} days a week`} value={field} onChange={onField} options={OPTIONS} />
      <p className="-mt-2 text-caption text-muted">
        Your gym plan runs Day 1 to Day {gym}, your {word.toLowerCase()} plan Day 1 to Day {field}. Each moves on when you complete a workout.
      </p>
      <input type="hidden" name="gymDays" value={gym} />
      <input type="hidden" name="fieldDays" value={field} />
    </div>
  );
}
