"use client";

import { AlertTriangle } from "@/components/icons";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-section px-6 py-20 text-center">
      <AlertTriangle size={36} className="text-danger" />
      <h1 className="text-title">That didn&apos;t load</h1>
      <p className="max-w-sm text-body text-muted">
        Something on our side broke. Your logged sets are saved. Try loading it again, or head back to Today.
      </p>
      <div className="mt-2 flex w-full max-w-xs flex-col gap-2">
        <Button size="lg" onClick={reset}>
          Try again
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/today">Go to Today</Link>
        </Button>
      </div>
    </div>
  );
}
