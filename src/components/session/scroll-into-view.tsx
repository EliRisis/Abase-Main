"use client";

import { useEffect, useRef } from "react";

/** Brings its content to the middle of the screen when it appears, so it can't be missed below the fold. */
export function ScrollIntoView({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
