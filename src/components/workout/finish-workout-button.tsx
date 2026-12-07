"use client";

import { useRef, type MouseEvent } from "react";
import { useFormStatus } from "react-dom";
import { finishWorkoutAction } from "@/app/(app)/log/[progressLogId]/actions";
import { Button } from "@/components/ui/button";
import { dur, ease, prefersReducedMotion } from "@/lib/motion";

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  const ref = useRef<HTMLButtonElement>(null);
  const running = useRef(false);

  // Finishing a workout happens once a day, so it gets the full gesture: crouch, spring past, settle, then submit.
  function onClick(e: MouseEvent<HTMLButtonElement>) {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    e.preventDefault();
    if (running.current) return;
    running.current = true;
    const crouch = dur("instant");
    const spring = dur("fast");
    const settle = dur("instant");
    const total = crouch + spring + settle;
    const anim = el.animate(
      [
        { scale: "1", easing: ease("in") },
        { scale: "0.94", offset: crouch / total, easing: ease("overshoot") },
        { scale: "1.06", offset: (crouch + spring) / total, easing: ease("out") },
        { scale: "1" },
      ],
      { duration: total },
    );
    anim.onfinish = () => {
      running.current = false;
      el.form?.requestSubmit(el);
    };
  }

  return (
    <Button ref={ref} type="submit" size="lg" className="w-full" loading={pending} onClick={onClick}>
      {label}
    </Button>
  );
}

export function FinishWorkoutButton({ progressLogId, label = "Finish workout" }: { progressLogId: string; label?: string }) {
  return (
    <form action={finishWorkoutAction.bind(null, progressLogId)}>
      <SubmitButton label={label} />
    </form>
  );
}
