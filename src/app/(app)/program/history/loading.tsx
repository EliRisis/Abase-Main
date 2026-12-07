import { Skeleton } from "@/components/ui/skeleton";

/** History: heading, then one row per past block. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-page">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="flex flex-col gap-section">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
    </div>
  );
}
