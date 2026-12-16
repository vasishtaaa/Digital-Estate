"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";

export default function PortalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <section className="max-w-2xl space-y-3">
      <h1>This part of your estate couldn’t load</h1>
      <Callout tone="danger" role="alert">
        <p>Check your connection, then try again.</p>
        {error.digest && <p className="font-mono text-xs">Reference ending in {error.digest.slice(-4)}</p>}
      </Callout>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={retry}>Try again</Button>
        <Link href="/dashboard" className="inline-flex min-h-11 items-center text-accent underline">Return to your estate</Link>
      </div>
    </section>
  );
}
