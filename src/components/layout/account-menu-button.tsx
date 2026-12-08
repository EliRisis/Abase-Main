"use client";

import { forwardRef } from "react";

/** The avatar button. Rendered on its own until the menu code has loaded, so it looks the same before and after. */
export const AccountButton = forwardRef<HTMLButtonElement, React.ComponentPropsWithoutRef<"button"> & { initial: string }>(
  function AccountButton({ initial, ...props }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        className="hit-44 flex h-9 w-9 items-center justify-center rounded-control bg-surface-raised text-button text-foreground ring-1 ring-border hover:ring-primary"
        aria-label="Account menu"
        aria-haspopup="menu"
        {...props}
      >
        {initial}
      </button>
    );
  },
);
