import { ChevronRight } from "@/components/icons";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface Crumb {
  label: string;
  /** Omit on the last crumb (the current page). */
  href?: string;
}

/**
 * Where this screen sits, for nested screens only (never on the five tab roots).
 * Under 640px it is a single back link to the parent ("‹ History") with a 44px hit area;
 * from 640px it shows the whole trail. The last crumb is the current page.
 */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const parent = [...items].reverse().find((c, i) => i > 0 && c.href);
  return (
    <nav aria-label="Breadcrumb" className={cn("text-label text-muted", className)}>
      {parent?.href && (
        <Link href={parent.href} className="hit-44 press inline-flex items-center gap-1 py-1 hover:text-foreground sm:hidden">
          <ChevronRight size={14} className="rotate-180" aria-hidden="true" />
          {parent.label}
        </Link>
      )}
      <ol className="hidden flex-wrap items-center gap-1 sm:flex">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="inline-flex min-w-0 items-center gap-1">
              {last || !c.href ? (
                <span aria-current={last ? "page" : undefined} className={cn("truncate", last && "text-foreground")}>
                  {c.label}
                </span>
              ) : (
                <Link href={c.href} className="hit-44 hover:text-foreground">
                  {c.label}
                </Link>
              )}
              {!last && <ChevronRight size={12} aria-hidden="true" className="shrink-0" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
