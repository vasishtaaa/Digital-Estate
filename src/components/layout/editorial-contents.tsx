import type { ReactNode } from "react";

export function EditorialContents({ sections, children }: { sections: readonly { id: string; title: string }[]; children: ReactNode }) {
  return (
    <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label="On this page" className="self-start rounded-lg border border-line bg-surface p-4 lg:sticky lg:top-24">
        <p className="font-semibold">On this page</p>
        <ul className="mt-2">
          {sections.map(({ id, title }) => <li key={id}><a href={`#${id}`} className="inline-flex min-h-9 items-center text-sm text-accent hover:underline">{title}</a></li>)}
        </ul>
      </nav>
      <div className="min-w-0 max-w-[68ch] space-y-8">{children}</div>
    </div>
  );
}
