"use client";

import { Pencil } from "@/components/icons";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

const loadDialog = () => import("@/components/program/edit-days-dialog");
const EditDaysDialog = dynamic(() => loadDialog().then((m) => m.EditDaysDialog), { ssr: false });

/**
 * The small "Edit days" button next to the week strip. Saving moves only today-and-later sessions
 * onto the new pattern; anything done, started or already past keeps its day exactly as it was.
 * The dialog code loads on hover, focus or the first press.
 */
export function EditDaysButton({ trainingDays }: { trainingDays: number[] }) {
  const [open, setOpen] = useState(false);
  const [opens, setOpens] = useState(0);
  const ref = useRef<HTMLButtonElement>(null);
  const preload = () => void loadDialog();

  return (
    <>
      <Button
        ref={ref}
        type="button"
        variant="ghost"
        size="sm"
        aria-haspopup="dialog"
        onPointerEnter={preload}
        onFocus={preload}
        onClick={() => {
          setOpens((n) => n + 1);
          setOpen(true);
        }}
      >
        <Pencil size={12} /> Edit days
      </Button>
      {opens > 0 && <EditDaysDialog key={opens} trainingDays={trainingDays} open={open} setOpen={setOpen} returnFocus={ref} />}
    </>
  );
}
