"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState } from "react";
import { logInAction, type AuthActionResult } from "../actions";
import { GoogleButton } from "@/components/auth/google-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState: AuthActionResult = {};

/** Passes `?next=` through the form so login returns to the page that asked for it. */
function NextField() {
  const next = useSearchParams().get("next");
  return next ? <input type="hidden" name="next" value={next} /> : null;
}

/** Shown after an email link was opened on another device than the one that signed up. */
function ConfirmedNote() {
  if (useSearchParams().get("confirmed") !== "1") return null;
  return (
    <p className="surface-inset px-3 py-3 text-body" role="status">
      Your email is confirmed. Log in here, or go back to the device you signed up on.
    </p>
  );
}

export default function LoginPage() {
  const [state, formAction, isPending] = useActionState(logInAction, initialState);

  return (
    <div className="flex flex-col gap-page">
      <div>
        <h1 className="text-title">Welcome back</h1>
        <p className="mt-1 text-body text-muted">Log in to keep training.</p>
      </div>

      <Suspense fallback={null}>
        <ConfirmedNote />
      </Suspense>

      <GoogleButton />

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-border" />
        <span className="text-caption font-medium text-muted">OR</span>
        <div className="h-px flex-1 bg-border" />
      </div>

      <form action={formAction} className="flex flex-col gap-section">
        <Suspense fallback={null}>
          <NextField />
        </Suspense>
        <div>
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
          />
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="••••••••"
          />
        </div>

        {state.error && (
          <p className="text-body text-danger" role="alert">
            {state.error}
          </p>
        )}

        <Button type="submit" size="lg" loading={isPending} className="mt-1">
          Log in
        </Button>
      </form>

      <p className="text-center text-body text-muted">
        New to Abase?{" "}
        <Link href="/signup" className="font-semibold text-primary-text">
          Create an account
        </Link>
      </p>
    </div>
  );
}
