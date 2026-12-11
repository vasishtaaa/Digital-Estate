import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

type PaginationProps = ComponentPropsWithRef<"nav"> & {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
};

export function Pagination({ page, pageCount, onPageChange, className, ...props }: PaginationProps) {
  if (pageCount <= 1) return null;

  return (
    <nav aria-label="Pagination" className={cn("flex flex-wrap items-center justify-between gap-2", className)} {...props}>
      <Button type="button" variant="secondary" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>Previous</Button>
      <span className="text-sm tabular-nums text-ink-muted" aria-live="polite">Page {page} of {pageCount}</span>
      <Button type="button" variant="secondary" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}>Next</Button>
    </nav>
  );
}
