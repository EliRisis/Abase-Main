import * as React from "react";
import { cn } from "@/lib/utils";

/** Number fields get a numeric keypad, no autofill, and select their contents on focus so a new value replaces the old. */
function selectOnFocus(e: React.FocusEvent<HTMLInputElement>) {
  e.currentTarget.select();
}

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, onFocus, ...props }, ref) => {
  const numeric = type === "number";
  return (
    <input
      ref={ref}
      type={type}
      inputMode={numeric ? "decimal" : undefined}
      autoComplete={numeric ? "off" : undefined}
      onFocus={numeric ? (e) => (selectOnFocus(e), onFocus?.(e)) : onFocus}
      className={cn(
        "flex h-12 w-full rounded-control border border-border-strong bg-background px-4 text-base text-foreground sm:text-body placeholder:text-muted transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
});
Input.displayName = "Input";
