"use client";

import { Check } from "@/components/icons";
import { EQUIPMENT_GROUPS } from "@/lib/equipment";
import { cn } from "@/lib/utils";

/** Check off what you can use. Emits one hidden `equipment` input per checked item. */
export function EquipmentPicker({ value, onChange, noInputs }: { value: string[]; onChange: (next: string[]) => void; noInputs?: boolean }) {
  const have = new Set(value);
  const toggle = (key: string) => onChange(have.has(key) ? value.filter((k) => k !== key) : [...value, key]);

  return (
    <div className="flex flex-col gap-section">
      {EQUIPMENT_GROUPS.map((group) => (
        <fieldset key={group.label} className="flex flex-col gap-2">
          <legend className="text-label mb-2 text-muted">{group.label}</legend>
          <div className="grid grid-cols-2 gap-2">
            {group.items.map((item) => {
              const on = have.has(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggle(item.key)}
                  className={cn(
                    "flex min-h-12 items-center justify-between gap-2 rounded-control border px-3 py-2 text-left text-body transition-colors",
                    on ? "border-primary bg-surface-raised" : "border-border bg-surface text-muted hover:bg-surface-raised",
                  )}
                >
                  {item.label}
                  {on && <Check size={16} className="shrink-0 text-primary-text" />}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      {!noInputs && value.map((k) => (
        <input key={k} type="hidden" name="equipment" value={k} />
      ))}
    </div>
  );
}
