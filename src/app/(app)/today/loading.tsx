import { Skeleton } from "@/components/ui/skeleton";

/** Today: date + weekday, check-in card, track tabs, week strip, then the session card. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-page">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-12 w-48" />
      </div>
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-11 w-full" />
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
      <Skeleton className="h-80 w-full" />
    </div>
  );
}
