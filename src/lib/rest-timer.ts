// The rest clock between sets. It stores the moment rest ends, not a count that ticks down, so it is still
// right after the phone was locked or the athlete looked at another app.

export interface Rest {
  /** Epoch ms when rest is over. */
  endsAt: number;
  /** Full length in seconds, for the progress bar. */
  total: number;
  /** The set that started it: unticking that set cancels the rest. */
  setId: string;
}

/** How long "time to go" stays up before the bar leaves by itself. */
export const GO_MS = 5000;
export const EXTRA_SECONDS = 30;

export function startRest(setId: string, seconds: number, now: number): Rest {
  return { setId, total: seconds, endsAt: now + seconds * 1000 };
}

/** More rest: added to what is left, or a fresh 30 seconds once the clock already ran out. */
export function extendRest(rest: Rest, now: number, seconds = EXTRA_SECONDS): Rest {
  const over = rest.endsAt <= now;
  return { ...rest, total: over ? seconds : rest.total + seconds, endsAt: Math.max(rest.endsAt, now) + seconds * 1000 };
}

export type RestView = { phase: "rest"; secondsLeft: number; fraction: number } | { phase: "go" } | { phase: "done" };

export function viewRest(rest: Rest, now: number): RestView {
  const left = rest.endsAt - now;
  if (left > 0) return { phase: "rest", secondsLeft: Math.ceil(left / 1000), fraction: Math.min(1, left / (rest.total * 1000)) };
  return left > -GO_MS ? { phase: "go" } : { phase: "done" };
}
