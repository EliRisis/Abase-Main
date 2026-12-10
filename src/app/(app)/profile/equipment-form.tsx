"use client";

import { useActionState, useState } from "react";
import { EquipmentPicker } from "@/components/program/equipment-picker";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateEquipmentAction, type ProfileActionResult } from "./actions";

const initialState: ProfileActionResult = {};

export function EquipmentForm({ initial }: { initial: string[] }) {
  const [state, formAction] = useActionState(updateEquipmentAction, initialState);
  const [equipment, setEquipment] = useState(initial);

  return (
    <details className="surface-card" id="equipment">
      <summary className="cursor-pointer list-none p-card-sm">
        <span className="block text-body font-semibold">Equipment</span>
        <span className="text-caption text-muted">{equipment.length} checked. Your workouts only use what you have.</span>
      </summary>
      <form action={formAction} className="flex flex-col gap-section border-t border-border p-card-sm">
        <EquipmentPicker value={equipment} onChange={setEquipment} />
        {state.error && (
          <p className="text-body text-danger" role="alert">
            {state.error}
          </p>
        )}
        {state.success && (
          <p className="text-body text-muted" role="status">
            Saved. The days ahead now use only this equipment.
          </p>
        )}
        <SubmitButton>Save equipment</SubmitButton>
      </form>
    </details>
  );
}
