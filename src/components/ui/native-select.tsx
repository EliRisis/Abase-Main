import { ChevronDown } from "@/components/icons";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * The phone's own picker, styled like the Radix Select trigger. For short, text-only lists:
 * no JS library, and on iOS and Android it opens the native wheel or sheet.
 * Use `Select` when options need icons.
 */
export const NativeSelect = React.forwardRef<HTMLSelectElement, React.ComponentPropsWithoutRef<"select">>(
  function NativeSelect({ className, children, ...props }, ref) {
    return (
      <span className="relative block">
        <select
          ref={ref}
          className={cn(
            "flex h-12 w-full appearance-none items-center rounded-control border border-border-strong bg-background pl-4 pr-10 text-base text-foreground sm:text-body outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 opacity-60" />
      </span>
    );
  },
);
