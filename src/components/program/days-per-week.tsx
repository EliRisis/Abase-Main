"use client";

import { Segmented } from "@/components/ui/segmented";
import { DEFAULT_TRAINING_DAYS, MAX_TRAINING_DAYS, MIN_TRAINING_DAYS, defaultTrainingDays } from "@/lib/program/schedule";

const SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const COUNTS = Object.keys(DEFAULT_TRAINING_DAYS)
  .map(Number)
  .filter((n) => n >= MIN_TRAINING_DAYS && n <= MAX_TRAINING_DAYS);

/**
 * "How many days a week?" as one row of numbers. The app spreads the sessions across the week.
 * Picking the count the athlete already has keeps their own days (`keep`), so nothing moves unless the
 * number changes. Specific weekdays for a single week are still changed with Edit days on the week strip.
 * Emits one hidden `name` input per weekday, the same shape the actions already read.
 */
export function DaysPerWeek({
  value,
  onChange,
  keep,
  label = "How many days a week can you train?",
  name = "trainingDays",
}: {
  /** ISO weekdays, 1=Mon..7=Sun. */
  value: number[];
  onChange: (days: number[]) => void;
  /** The athlete's current days, reused when they pick the same count. */
  keep?: number[];
  label?: string;
  name?: string;
}) {
  const pick = (n: number) => onChange(keep && keep.length === n ? keep : defaultTrainingDays(n));
  return (
    <div>
      <Segmented label={label} value={value.length} onChange={pick} options={COUNTS.map((n) => ({ value: n, label: String(n) }))} />
      <p className="mt-2 text-caption text-muted">
        {value.length} days a week: {value.map((d) => SHORT[d - 1]).join(", ")}.
      </p>
      {value.map((d) => (
        <input key={d} type="hidden" name={name} value={d} />
      ))}
    </div>
  );
}
