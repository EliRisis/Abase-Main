"use client";

import { CalendarRange, Dumbbell, Home, LineChart, User } from "@/components/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isNavActive } from "@/lib/nav";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/today", label: "Today", icon: Home },
  { href: "/program", label: "Program", icon: CalendarRange },
  { href: "/plans", label: "Modules", icon: Dumbbell },
  { href: "/progress", label: "Progress", icon: LineChart },
  { href: "/profile", label: "Profile", icon: User },
];

export function BottomNav() {
  const pathname = usePathname();
  const activeIndex = ITEMS.findIndex((item) => isNavActive(pathname, item.href));

  return (
    <nav className="sticky bottom-0 z-40 border-t border-border bg-background safe-bottom sm:hidden">
      <div className="relative mx-auto flex max-w-lg items-stretch justify-around">
        {/* One indicator for the whole bar: it slides to the active tab instead of each tab drawing its own. */}
        <span
          aria-hidden="true"
          className={cn(
            "absolute left-0 top-0 h-[3px] transition-[transform,opacity] duration-base ease-in-out",
            activeIndex === -1 && "opacity-0",
          )}
          style={{ width: `${100 / ITEMS.length}%`, transform: `translateX(${Math.max(activeIndex, 0) * 100}%)` }}
        >
          <span className="mx-4 block h-full bg-primary" />
        </span>
        {ITEMS.map((item, i) => {
          const active = i === activeIndex;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "press flex flex-1 flex-col items-center gap-1 pb-2 pt-3 text-label-sm",
                active ? "text-foreground" : "text-muted",
              )}
            >
              <item.icon size={22} className={active ? "text-primary-text" : undefined} />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
