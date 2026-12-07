"use client";

import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/**
 * Confirm before a destructive action (delete, remove, archive). Cancel on the left, the destructive
 * button on the right in `danger`. The action runs in a transition; on failure the dialog stays open
 * and a toast says what went wrong.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  onConfirm,
  successMessage,
}: {
  trigger: ReactNode;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  /** Return an error string (or throw) to keep the dialog open. */
  onConfirm: () => Promise<unknown>;
  successMessage?: string | ((result: unknown) => string);
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function confirm() {
    start(async () => {
      try {
        const result = await onConfirm();
        const error = typeof result === "string" ? result : (result as { error?: string } | null | undefined)?.error;
        if (error) {
          toast.error(error);
          return;
        }
        setOpen(false);
        if (successMessage) toast.success(typeof successMessage === "function" ? successMessage(result) : successMessage);
      } catch {
        toast.error("Couldn't do that. Check your connection and try again.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant="danger" loading={pending} onClick={confirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
