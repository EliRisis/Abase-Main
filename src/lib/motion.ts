// Motion tokens for the Web Animations API. The values live in globals.css; this reads them so
// scripted animations use the same durations and curves as CSS ones.

export type DurationToken = "instant" | "fast" | "base" | "slow";
export type EaseToken = "out" | "in" | "in-out" | "overshoot";

const FALLBACK_MS: Record<DurationToken, number> = { instant: 90, fast: 160, base: 220, slow: 280 };

function cssVar(name: string): string {
  if (typeof window === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** A duration token in milliseconds. */
export function dur(token: DurationToken): number {
  const n = parseFloat(cssVar(`--dur-${token}`));
  return Number.isFinite(n) ? n : FALLBACK_MS[token];
}

/** An easing token as a cubic-bezier() string. */
export function ease(token: EaseToken): string {
  return cssVar(`--ease-${token}`) || "ease-out";
}

/** Gap between steps of a staged sequence (done screen). */
export const STAGE_GAP_MS = 60;

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
