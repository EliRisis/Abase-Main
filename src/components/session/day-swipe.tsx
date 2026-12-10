"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";

/** Swipe right for the previous day, left for the next. The arrows do the same thing. */
export function DaySwipe({ prev, next, children }: { prev: string | null; next: string | null; children: React.ReactNode }) {
  const router = useRouter();
  const start = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      onTouchStart={(e) => {
        start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        if (!start.current) return;
        const dx = e.changedTouches[0].clientX - start.current.x;
        const dy = e.changedTouches[0].clientY - start.current.y;
        start.current = null;
        if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) / 2) return;
        const href = dx > 0 ? prev : next;
        if (href) router.push(href, { scroll: false });
      }}
    >
      {children}
    </div>
  );
}
