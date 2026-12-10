"use client";

import { useState } from "react";

/** The current cycle shows by default; the ones after it hide behind one row. */
export function ShowMoreWeeks({ initial, more }: { initial: React.ReactNode; more: React.ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      {initial}
      {expanded ? (
        more
      ) : (
        <button type="button" onClick={() => setExpanded(true)} className="hit-44 text-label py-1 text-left text-muted hover:text-foreground">
          Show later cycles
        </button>
      )}
    </>
  );
}
