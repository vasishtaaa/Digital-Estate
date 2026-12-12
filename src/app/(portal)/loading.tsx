import { Skeleton } from "@/components/ui/skeleton";

export default function PortalLoading() {
  return (
    <div className="space-y-4" role="status" aria-label="Opening your workspace">
      <Skeleton className="h-10 w-3/5" />
      <Skeleton className="h-5 max-w-96" />
      <Skeleton className="h-48" />
      <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
    </div>
  );
}
