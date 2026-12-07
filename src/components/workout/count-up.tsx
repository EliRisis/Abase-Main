"use client";

import { useEffect, useRef } from "react";
import { dur, prefersReducedMotion, STAGE_GAP_MS } from "@/lib/motion";

/** "1,234" -> 1234; "4.62" -> 4.62. */
function parse(text: string) {
  const n = Number(text.replace(/,/g, ""));
  const decimals = text.includes(".") ? text.split(".")[1].length : 0;
  return { n, decimals };
}

/**
 * Counts a stat up from zero as step 3 of the done screen's sequence. The server renders the final
 * value (so it reads correctly without JS); the tile is still invisible when this resets it to zero.
 */
export function CountUp({ value, step = 3 }: { value: string; step?: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  // Writes straight to the DOM node each frame instead of re-rendering React 60 times.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { n, decimals } = parse(value);
    if (!Number.isFinite(n) || n === 0 || prefersReducedMotion()) return;
    const format = (x: number) => x.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const length = dur("slow");
    const delay = (step - 1) * (length + STAGE_GAP_MS);
    let frame = 0;
    let start = 0;
    const tick = (t: number) => {
      if (!start) start = t;
      const p = Math.min(1, (t - start) / length);
      // ease-out cubic: fast start, soft landing (matches --ease-out closely enough for a counter)
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = format(n * eased);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    el.textContent = format(0);
    const timer = window.setTimeout(() => {
      frame = requestAnimationFrame(tick);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      el.textContent = value;
    };
  }, [value, step]);

  return <span ref={ref}>{value}</span>;
}
