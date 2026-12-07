"use client";

import { Moon, Sun } from "@/components/icons";
import { useTheme } from "./theme-provider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle theme"
      className="hit-44 inline-flex h-9 w-9 items-center justify-center rounded-control border border-border bg-transparent text-foreground press hover:border-primary"
    >
      {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
