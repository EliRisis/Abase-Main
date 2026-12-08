"use client";

import { Slot } from "@radix-ui/react-slot";
import dynamic from "next/dynamic";
import { useRef, useState, type ReactNode } from "react";
import type { ConfirmDialogProps } from "@/components/ui/confirm-dialog-body";

const loadBody = () => import("@/components/ui/confirm-dialog-body");
const ConfirmDialogBody = dynamic(() => loadBody().then((m) => m.ConfirmDialogBody), { ssr: false });

/**
 * Confirm before a destructive action (delete, remove, archive). Cancel on the left, the destructive
 * button on the right in `danger`. The action runs in a transition; on failure the dialog stays open
 * and a toast says what went wrong.
 *
 * Only the trigger ships with the page. The dialog code loads on hover, focus or the first press,
 * since most visits never open it.
 */
export function ConfirmDialog({ trigger, ...props }: ConfirmDialogProps & { trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const triggerRef = useRef<HTMLElement>(null);
  const preload = () => void loadBody();

  return (
    <>
      <Slot
        ref={triggerRef}
        aria-haspopup="dialog"
        onPointerEnter={preload}
        onFocus={preload}
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
      >
        {trigger}
      </Slot>
      {mounted && <ConfirmDialogBody {...props} open={open} setOpen={setOpen} returnFocus={triggerRef} />}
    </>
  );
}
