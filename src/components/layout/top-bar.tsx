"use client";

import { CalendarRange, Dumbbell, Home, LineChart } from "@/components/icons";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AccountButton } from "@/components/layout/account-menu-button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { isNavActive } from "@/lib/nav";
import { cn } from "@/lib/utils";

const loadMenu = () => import("@/components/layout/account-menu");
const AccountMenu = dynamic(() => loadMenu().then((m) => m.AccountMenu), {
  // same footprint as the button, for the rare click that lands before the code
  loading: () => <span className="h-9 w-9 rounded-control bg-surface-raised ring-1 ring-border" />,
});

const NAV_ITEMS = [
  { href: "/today", label: "Today", icon: Home },
  { href: "/program", label: "Program", icon: CalendarRange },
  { href: "/plans", label: "Modules", icon: Dumbbell },
  { href: "/progress", label: "Progress", icon: LineChart },
];

export function TopBar({
  displayName,
  isAdmin,
}: {
  displayName: string;
  isAdmin: boolean;
}) {
  const pathname = usePathname();
  const initial = displayName.trim().charAt(0).toUpperCase() || "A";
  // The menu code loads on first intent (hover, focus, press) and the menu opens on the click.
  const [menuOpened, setMenuOpened] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background safe-top">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <div className="flex items-center gap-8">
          <Link href="/today" className="hit-44 flex items-center gap-2 text-title leading-none tracking-wide" aria-label="Abase home">
            <span className="flex h-7 w-7 items-center justify-center rounded-chip bg-primary text-primary-foreground">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3l9 15H3z" /><rect x="6" y="20" width="12" height="2.5" /></svg>
            </span>
            <span>Abase</span>
          </Link>
          <nav className="hidden items-center gap-1 sm:flex">
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "hit-44 border-b-[3px] px-3 py-2 text-button transition-colors",
                    active
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          {menuOpened ? (
            <AccountMenu initial={initial} isAdmin={isAdmin} defaultOpen />
          ) : (
            <AccountButton
              initial={initial}
              onPointerEnter={() => void loadMenu()}
              onFocus={() => void loadMenu()}
              onPointerDown={() => void loadMenu()}
              onClick={() => setMenuOpened(true)}
            />
          )}
        </div>
      </div>
    </header>
  );
}
