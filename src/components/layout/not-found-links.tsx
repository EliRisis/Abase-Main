"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { isSessionCookieName } from "@/lib/auth-cookie";

/** Same signal the proxy uses: a Supabase auth cookie. Reading it needs no Supabase client in the bundle. */
const hasAuthCookie = () => document.cookie.split("; ").some((c) => isSessionCookieName(c.split("=")[0]));
const noSubscribe = () => () => {};

/**
 * The 404's way out depends on sign-in: Today and Program for athletes, Sign up and Home for visitors.
 * Checked in the browser so the 404 and every static page stay static. Reading the cookie keeps the
 * ~70 kB Supabase client out of the 404 (and out of every route's client manifest).
 */
export function NotFoundLinks() {
  // null on the server and during hydration, then the cookie's answer
  const signedIn = useSyncExternalStore(noSubscribe, hasAuthCookie, () => null);

  const [primary, secondary] = signedIn
    ? [
        { href: "/today", label: "Go to Today" },
        { href: "/program", label: "See your program" },
      ]
    : [
        { href: "/signup", label: "Sign up" },
        { href: "/", label: "Home" },
      ];

  return (
    // invisible (not absent) until we know, so the page doesn't jump
    <div className={signedIn === null ? "invisible mt-2 flex w-full max-w-xs flex-col gap-2" : "mt-2 flex w-full max-w-xs flex-col gap-2"}>
      <Button asChild size="lg">
        <Link href={primary.href}>{primary.label}</Link>
      </Button>
      <Button asChild size="lg" variant="outline">
        <Link href={secondary.href}>{secondary.label}</Link>
      </Button>
    </div>
  );
}
