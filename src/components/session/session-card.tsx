import { CheckCircle2 } from "@/components/icons";
import { SessionExercises, type ExerciseLine } from "@/components/session/session-exercises";
import { SessionHeader } from "@/components/session/session-ui";
import { SubmitButton } from "@/components/ui/submit-button";
import { countsAsWork } from "@/lib/program/muscles";
import type { Session } from "@/lib/program/sessions";
import type { Surface } from "@/lib/program/surface";

/**
 * One session of a day (weight room, field or recovery) as its own card, with its own start button and
 * its own done state. A day with two sessions renders two of these, never one merged list.
 */
export function SessionCard({
  session,
  lines,
  minutes,
  equipment,
  position,
  positionSlug,
  surface,
  status,
  action,
  startLabel,
}: {
  surface?: Surface;
  session: Session;
  lines: ExerciseLine[];
  minutes?: number | null;
  equipment?: string[];
  /** e.g. "1 of 2" when the day has two sessions */
  position?: string;
  /** The athlete's position, drawn on the session header. */
  positionSlug?: string | null;
  status: "todo" | "started" | "done";
  /** Server action (already bound) that starts this session. */
  action?: () => Promise<void>;
  startLabel?: string;
}) {
  const work = lines.filter((l) => countsAsWork(l.block, l)).length;
  const bits = [`${work} exercise${work === 1 ? "" : "s"}`, minutes ? `~${minutes} min` : null, equipment && equipment.length ? `Bring: ${equipment.join(", ")}` : session === "field" ? (surface === "court" ? "Bring: cones, a basketball court" : "Bring: cones, a clear space") : null];
  return (
    <section className="surface-card overflow-clip" aria-label={`${session.replace("_", " ")} session`}>
      <SessionHeader
        session={session}
        positionSlug={positionSlug}
        surface={surface}
        meta={bits.filter(Boolean).join(" · ")}
        action={
          position ? <span className="text-label shrink-0 text-muted">{position}</span> : undefined
        }
      />
      <div className="flex flex-col gap-section p-card-sm">
        {status === "done" ? (
          <div className="flex items-center gap-2 bg-primary px-3 py-3 text-primary-foreground">
            <CheckCircle2 size={20} />
            <span className="text-heading">Session complete</span>
          </div>
        ) : (
          <>
            <SessionExercises session={session} lines={lines} />
            {action && (
              <form action={action} className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 sm:static">
                <SubmitButton size="lg" className="w-full">
                  {startLabel ?? (status === "started" ? "Continue session" : "Start session")}
                </SubmitButton>
              </form>
            )}
          </>
        )}
      </div>
    </section>
  );
}
