import { notFound } from "next/navigation";
import { Badge, Button, Card, FieldLabel, Input } from "@/components/ui/primitives";
import { ThemeControl } from "@/components/layout/theme-control";

export default function KitchenSinkPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto max-w-5xl space-y-10 px-(--gutter) py-12">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1>DigitalEstate design system</h1>
          <p className="mt-2 max-w-[68ch] text-ink-muted">
            Preview the typography, colors, and shared controls in each theme.
          </p>
        </div>
        <ThemeControl />
      </header>

      <section aria-labelledby="type-samples">
        <h2 id="type-samples">Typography</h2>
        <p className="mt-3 font-serif text-(length:--type-display)">Private archive</p>
        <p className="text-ink-muted">Your papers stay sealed until your access conditions are met.</p>
        <p className="mt-2 font-mono text-sm tabular-nums">24 days remaining</p>
      </section>

      <section aria-labelledby="state-samples">
        <h2 id="state-samples">Status colors</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone="emerald">Sealed</Badge>
          <Badge tone="amber">Waiting</Badge>
          <Badge tone="rose">Blocked</Badge>
          <Badge tone="sky">Information</Badge>
        </div>
      </section>

      <section aria-labelledby="control-samples">
        <h2 id="control-samples">Controls</h2>
        <Card className="mt-3 max-w-[32rem] space-y-4">
          <div>
            <FieldLabel htmlFor="sample-archive">Archive name</FieldLabel>
            <Input id="sample-archive" placeholder="Family archive" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button">Save changes</Button>
            <Button type="button" variant="secondary">Cancel</Button>
            <Button type="button" variant="danger" disabled>Remove</Button>
          </div>
        </Card>
      </section>
    </main>
  );
}
