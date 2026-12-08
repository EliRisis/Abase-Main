"use client";

import { useActionState, useEffect, useState, type RefObject } from "react";
import { toast } from "sonner";
import { setTrainingDaysAction, type ActionResult } from "@/app/(app)/program/actions";
import { DayChips } from "@/components/program/day-chips";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const initialState: ActionResult = {};

/** The dialog behind "Edit days", loaded on demand. Remounted on every open, so it starts from the saved days. */
export function EditDaysDialog({
  trainingDays,
  open,
  setOpen,
  returnFocus,
}: {
  trainingDays: number[];
  open: boolean;
  setOpen: (open: boolean) => void;
  returnFocus: RefObject<HTMLElement | null>;
}) {
  const [days, setDays] = useState(trainingDays);
  const [state, formAction, isPending] = useActionState(setTrainingDaysAction, initialState);

  useEffect(() => {
    if (state.success) {
      toast.success("Days updated. Today and later sessions moved to match.");
      setOpen(false);
    }
  }, [state, setOpen]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          returnFocus.current?.focus();
        }}
      >
        <DialogTitle>Which days can you train?</DialogTitle>
        <form action={formAction} className="mt-4 flex flex-col gap-section">
          <DayChips value={days} onChange={setDays} />
          {state.error && (
            <p className="text-body text-danger" role="alert">
              {state.error}
            </p>
          )}
          <p className="text-caption text-muted">Moves today-and-later sessions onto the new days, keeping their content and order. Anything done, started or in the past stays put.</p>
          <Button type="submit" loading={isPending} disabled={days.join() === trainingDays.join()}>
            Save
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
