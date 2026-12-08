"use client";

import { Flag, HeartPulse, Target, Trash2 } from "@/components/icons";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  addEventAction,
  addLimitationAction,
  clearTargetDateAction,
  removeEventAction,
  removeLimitationAction,
  setTargetDateAction,
  type CoachResult,
} from "@/app/(app)/program/coach/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { BODY_AREAS, BODY_AREA_LABEL, EVENT_TYPES, EVENT_TYPE_LABEL, SIDES, SIDE_LABEL } from "@/lib/training";
import type { CalendarEventType, LimitationBodyArea, LimitationSide } from "@/lib/database.types";

function useCoachAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function run(fn: () => Promise<CoachResult>, okMessage: string, after?: () => void) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (res.error) {
        setError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(res.rebuilt ? `${okMessage}. Your upcoming sessions were re-planned.` : okMessage);
      after?.();
    });
  }
  return { pending, error, setError, run };
}

const localToday = () => new Date().toLocaleDateString("en-CA");

function Panel({ icon, title, blurb, children }: { icon: React.ReactNode; title: string; blurb: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-section surface-card p-card">
      <div>
        <h2 className="flex items-center gap-2 text-subheading">
          <span className="text-primary-text">{icon}</span> {title}
        </h2>
        <p className="mt-1 text-caption text-muted">{blurb}</p>
      </div>
      {children}
    </section>
  );
}

// ------------------------------------------------------------------ target date
export function TargetDatePanel({ target }: { target: { date: string; event: string | null } | null }) {
  const [date, setDate] = useState(target?.date ?? "");
  const [event, setEvent] = useState(target?.event ?? "");
  const { pending, error, run } = useCoachAction();

  // Validated by the action (same zod schema), whose message shows inline and as a toast.
  function save() {
    run(() => setTargetDateAction({ date, event: event.trim() || null }), "Target date saved");
  }

  return (
    <Panel
      icon={<Target size={16} />}
      title="Target date"
      blurb="A combine, tryouts or season start. Your training builds toward peaking on that date: strength and volume early, speed and power later, and a sharp taper in the final week."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="target-date">Date</Label>
          <Input id="target-date" type="date" value={date} min={localToday()} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="target-event">What is it? (optional)</Label>
          <Input id="target-event" value={event} maxLength={100} placeholder="Combine, tryouts, opening game" onChange={(e) => setEvent(e.target.value)} />
        </div>
      </div>
      {error && (
        <p className="text-body text-danger" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" loading={pending} onClick={save} disabled={!date}>
          Save target date
        </Button>
        {target && (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() =>
              run(
                () => clearTargetDateAction(),
                "Target date cleared",
                () => {
                  setDate("");
                  setEvent("");
                },
              )
            }
          >
            Clear
          </Button>
        )}
      </div>
    </Panel>
  );
}

// ------------------------------------------------------------------ go-easy flags
export function LimitationsPanel({ items }: { items: { id: string; area: LimitationBodyArea; side: LimitationSide; note: string | null }[] }) {
  const [area, setArea] = useState<LimitationBodyArea>("knee");
  const [side, setSide] = useState<LimitationSide>("both");
  const [note, setNote] = useState("");
  const { pending, error, run } = useCoachAction();

  function add() {
    run(() => addLimitationAction({ area, side, note: note.trim() || null }), "Flag added", () => setNote(""));
  }

  return (
    <Panel
      icon={<HeartPulse size={16} />}
      title="Go easy on"
      blurb="Pick an area to be gentle with and your program will choose fewer exercises that load it and lighten the ones it can't avoid. It's a simple preference, not a diagnosis."
    >
      {items.length > 0 && (
        <ul className="flex flex-col divide-y divide-border surface-inset">
          {items.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 px-3 py-3 text-body">
              <span>
                <span className="font-semibold">
                  {l.side === "both" ? "" : `${SIDE_LABEL[l.side]} `}
                  {BODY_AREA_LABEL[l.area]}
                </span>
                {l.note && <span className="text-muted"> · {l.note}</span>}
              </span>
              <ConfirmDialog
                trigger={
                  <Button size="icon" variant="ghost" aria-label={`Remove ${BODY_AREA_LABEL[l.area]}`} disabled={pending}>
                    <Trash2 size={15} className="text-danger" />
                  </Button>
                }
                title={`Stop going easy on your ${BODY_AREA_LABEL[l.area].toLowerCase()}?`}
                description="Your upcoming sessions are re-planned without this flag. Anything done or started stays as it is."
                confirmLabel="Remove flag"
                onConfirm={() => removeLimitationAction(l.id)}
                successMessage={(r) => ((r as { rebuilt?: boolean }).rebuilt ? "Flag removed. Your upcoming sessions were re-planned." : "Flag removed")}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="lim-area">Area</Label>
          <NativeSelect id="lim-area" value={area} onChange={(e) => setArea(e.target.value as LimitationBodyArea)}>
            {BODY_AREAS.map((v) => (
              <option key={v} value={v}>
                {BODY_AREA_LABEL[v]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="lim-side">Side</Label>
          <NativeSelect id="lim-side" value={side} onChange={(e) => setSide(e.target.value as LimitationSide)}>
            {SIDES.map((v) => (
              <option key={v} value={v}>
                {SIDE_LABEL[v]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="lim-note">Note (optional)</Label>
          <Input id="lim-note" value={note} maxLength={200} placeholder="e.g. feeling tight lately" onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
      {error && (
        <p className="text-body text-danger" role="alert">
          {error}
        </p>
      )}
      <Button size="sm" variant="secondary" className="self-start" loading={pending} onClick={add} disabled={items.length >= 6}>
        Add flag
      </Button>
      {items.length >= 6 && <p className="text-caption text-muted">You can flag up to 6 areas at once.</p>}
    </Panel>
  );
}

// ------------------------------------------------------------------ calendar
export function CalendarPanel({ events }: { events: { id: string; date: string; type: CalendarEventType; note: string | null }[] }) {
  const [date, setDate] = useState("");
  const [type, setType] = useState<CalendarEventType>("game");
  const [note, setNote] = useState("");
  const [repeat, setRepeat] = useState("1");
  const { pending, error, run } = useCoachAction();

  function add() {
    const weeks = Math.min(16, Math.max(1, Math.trunc(Number(repeat) || 1)));
    run(
      () => addEventAction({ date, type, note: note.trim() || null, repeatWeeks: weeks }),
      weeks > 1 ? `${weeks} ${EVENT_TYPE_LABEL[type].toLowerCase()}s added` : `${EVENT_TYPE_LABEL[type]} added`,
      () => {
        setDate("");
        setNote("");
        setRepeat("1");
      },
    );
  }

  return (
    <Panel
      icon={<Flag size={16} />}
      title="Games & practices"
      blurb="Add them and your program lightens around them: no lifting on game day, activation the day before, recovery after, and moderate sessions on practice days."
    >
      {events.length > 0 && (
        <ul className="flex max-h-64 flex-col divide-y divide-border overflow-y-auto surface-inset">
          {events.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2 text-body">
              <span>
                <span className="font-semibold">{EVENT_TYPE_LABEL[e.type]}</span> ·{" "}
                {new Date(`${e.date}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
                {e.note && <span className="text-muted"> · {e.note}</span>}
              </span>
              <ConfirmDialog
                trigger={
                  <Button size="icon" variant="ghost" aria-label="Remove event" disabled={pending}>
                    <Trash2 size={15} className="text-danger" />
                  </Button>
                }
                title={`Remove this ${EVENT_TYPE_LABEL[e.type].toLowerCase()}?`}
                description="Your upcoming sessions are re-planned around the change. Anything done or started stays as it is."
                confirmLabel="Remove"
                onConfirm={() => removeEventAction(e.id)}
                successMessage={(r) => ((r as { rebuilt?: boolean }).rebuilt ? "Event removed. Your upcoming sessions were re-planned." : "Event removed")}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-3 sm:grid-cols-4">
        <div>
          <Label htmlFor="ev-date">Date</Label>
          <Input id="ev-date" type="date" value={date} min={localToday()} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="ev-type">Type</Label>
          <NativeSelect id="ev-type" value={type} onChange={(e) => setType(e.target.value as CalendarEventType)}>
            {EVENT_TYPES.map((v) => (
              <option key={v} value={v}>
                {EVENT_TYPE_LABEL[v]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="ev-repeat">Repeat weekly for</Label>
          <Input id="ev-repeat" type="number" min={1} max={16} value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="ev-note">Note (optional)</Label>
          <Input id="ev-note" value={note} maxLength={200} placeholder="vs. Central High" onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
      {error && (
        <p className="text-body text-danger" role="alert">
          {error}
        </p>
      )}
      <Button size="sm" variant="secondary" className="self-start" loading={pending} onClick={add} disabled={!date}>
        Add to calendar
      </Button>
    </Panel>
  );
}
