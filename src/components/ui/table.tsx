import type { ComponentPropsWithRef, Key, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface TableColumn<Row> {
  id: string;
  label: string;
  cell: (row: Row) => ReactNode;
  numeric?: boolean;
}

type TableProps<Row> = ComponentPropsWithRef<"table"> & {
  caption: string;
  columns: readonly TableColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => Key;
};

export function Table<Row>({ caption, columns, rows, rowKey, className, ...props }: TableProps<Row>) {
  return (
    <table role="table" className={cn("block w-full text-left text-sm sm:table", className)} {...props}>
      <caption className="sr-only">{caption}</caption>
      <thead role="rowgroup" className="sr-only sm:not-sr-only sm:table-header-group">
        <tr role="row" className="border-b border-line">
          {columns.map(({ id, label, numeric }) => <th role="columnheader" scope="col" key={id} className={cn("px-3 py-2 font-medium text-ink-muted", numeric && "text-right")}>{label}</th>)}
        </tr>
      </thead>
      <tbody role="rowgroup" className="grid gap-3 sm:table-row-group">
        {rows.map((row) => (
          <tr role="row" key={rowKey(row)} className="grid rounded-xl border border-line bg-surface p-2 sm:table-row sm:rounded-none sm:border-0 sm:border-b sm:p-0">
            {columns.map(({ id, label, cell, numeric }) => (
              <td role="cell" key={id} className={cn("grid min-w-0 grid-cols-[minmax(5rem,0.8fr)_minmax(0,1fr)] items-baseline gap-2 break-words px-2 py-1.5 sm:table-cell sm:px-3 sm:py-3", numeric && "tabular-nums sm:text-right")}>
                <span aria-hidden className="font-medium text-ink-muted sm:hidden">{label}</span>
                <span>{cell(row)}</span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
