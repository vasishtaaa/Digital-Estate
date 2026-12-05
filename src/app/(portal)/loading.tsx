import { Skeleton } from "@/components/ui/primitives";

export default function PortalLoading() {
  return (
    <div role="status" className="space-y-5 p-2">
      <span className="sr-only">Loading your workspace</span>
      <Skeleton className="h-9 max-w-xs" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}
