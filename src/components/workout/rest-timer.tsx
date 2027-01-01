"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { clock } from "@/lib/program/sessions";
import { EXTRA_SECONDS, extendRest, startRest, viewRest, type Rest } from "@/lib/rest-timer";
import { cn } from "@/lib/utils";

interface RestTimer {
  /** A set was ticked: start its rest, unless it was the last one of the session. */
  tick: (setId: string, restSeconds: number | null) => void;
  /** A set was unticked: its rest no longer applies. */
  untick: (setId: string) => void;
  /** Sets marked done in one go (already lifted): nothing to rest for. */
  finish: (setIds: string[]) => void;
}

const RestContext = createContext<RestTimer>({ tick: () => {}, untick: () => {}, finish: () => {} });
const BarContext = createContext<{ rest: Rest | null; setRest: (r: Rest | null) => void }>({ rest: null, setRest: () => {} });

export const useRestTimer = () => useContext(RestContext);

/** One rest clock for the whole session. `openSets` are the sets not ticked off when the page loaded. */
export function RestTimerProvider({ openSets, children }: { openSets: string[]; children: React.ReactNode }) {
  const [rest, setRest] = useState<Rest | null>(null);
  const open = useRef(new Set(openSets));
  const openKey = openSets.join();

  // the page was reloaded with fresh data, e.g. after "Everything as prescribed"
  useEffect(() => {
    open.current = new Set(openKey ? openKey.split(",") : []);
  }, [openKey]);

  const timer = useMemo<RestTimer>(
    () => ({
      tick(setId, restSeconds) {
        open.current.delete(setId);
        setRest(restSeconds && open.current.size > 0 ? startRest(setId, restSeconds, Date.now()) : null);
      },
      untick(setId) {
        open.current.add(setId);
        setRest((r) => (r?.setId === setId ? null : r));
      },
      finish(setIds) {
        for (const id of setIds) open.current.delete(id);
        setRest(null);
      },
    }),
    [],
  );
  const allDone = openSets.length === 0;
  const bar = useMemo(() => ({ rest: allDone ? null : rest, setRest }), [allDone, rest]);

  return (
    <RestContext.Provider value={timer}>
      <BarContext.Provider value={bar}>{children}</BarContext.Provider>
    </RestContext.Provider>
  );
}

/** The bar above "Finish": time left, more time, or skip. It never blocks logging the next set early. */
export function RestBar() {
  const { rest, setRest } = useContext(BarContext);
  return rest ? <RunningBar key={rest.setId + rest.endsAt} rest={rest} setRest={setRest} /> : null;
}

function RunningBar({ rest, setRest }: { rest: Rest; setRest: (r: Rest | null) => void }) {
  const [view, setView] = useState(() => viewRest(rest, Date.now()));
  const go = view.phase !== "rest";

  useEffect(() => {
    let buzzed = false;
    const update = () => {
      const next = viewRest(rest, Date.now());
      if (next.phase === "done") return setRest(null);
      if (next.phase === "go" && !buzzed) {
        buzzed = true;
        navigator.vibrate?.(200); // Android only; iPhones ignore it
      }
      setView(next);
    };
    const t = setInterval(update, 250);
    // browsers pause timers in the background: catch up the moment the athlete is back
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", update);
    };
  }, [rest, setRest]);

  return (
    <div className={cn("mb-2 overflow-hidden rounded-control border", go ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface-raised")}>
      <div className="flex items-center justify-between gap-3 px-3 py-2">
        <p className="flex items-baseline gap-2" role="timer">
          <span className={cn("text-label", !go && "text-muted")}>{go ? "Rest is over" : "Rest"}</span>
          <span className="text-stat-sm tabular-nums">{view.phase === "rest" ? clock(view.secondsLeft) : "Go"}</span>
        </p>
        <span className="sr-only" role="status">
          {go ? "Rest is over" : ""}
        </span>
        <div className="flex shrink-0 gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => setRest(extendRest(rest, Date.now()))}>
            +{EXTRA_SECONDS} sec
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => setRest(null)}>
            {go ? "Close" : "Skip"}
          </Button>
        </div>
      </div>
      {view.phase === "rest" && (
        <div className="h-1 bg-border">
          <div className="h-full origin-left bg-primary transition-transform duration-300 ease-linear" style={{ transform: `scaleX(${view.fraction})` }} />
        </div>
      )}
    </div>
  );
}
