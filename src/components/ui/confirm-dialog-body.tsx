"use client";

import { useTransition, type ReactNode, type RefObject } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface ConfirmDialogProps {
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  /** Return an error string (or throw) to keep the dialog open. */
  onConfirm: () => Promise<unknown>;
  successMessage?: string | ((result: unknown) => string);
}

/** The dialog itself, loaded on demand by ConfirmDialog. */
export function ConfirmDialogBody({
  open,
  setOpen,
  returnFocus,
  title,
  description,
  confirmLabel,
  onConfirm,
  successMessage,
}: ConfirmDialogProps & { open: boolean; setOpen: (open: boolean) => void; returnFocus: RefObject<HTMLElement | null> }) {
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
      <DialogContent
        onCloseAutoFocus={(e) => {
          // there is no Radix trigger, so hand focus back to ours
          e.preventDefault();
          returnFocus.current?.focus();
        }}
      >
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
