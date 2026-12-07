import { Skeleton } from "@/components/ui/skeleton";

/** Metrics: heading, then a grid of test cards. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-page">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-36" />
        <Skeleton className="h-4 w-60" />
      </div>
      <div className="grid gap-section sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-36 w-full" />
        ))}
      </div>
    </div>
  );
}
