"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button, Card, Skeleton } from "@/components/ui/primitives";

interface NomineeAsset {
  id: string;
  name: string;
  nominee: string;
  matchesPlan: boolean;
}

export default function NomineeCheckerPage() {
  const [assets, setAssets] = useState<NomineeAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/nominee-checker")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not check nominees.");
        if (!cancelled) setAssets(data.assets);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not check nominees.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <Skeleton className="h-80 w-full" />;
  const mismatches = assets.filter((asset) => asset.nominee && !asset.matchesPlan);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Nominee Mismatch Checker</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Compare the nominee recorded by each institution with beneficiaries
          who have accepted your DigitalEstate plan. This does not change any
          institution&apos;s official nomination.
        </p>
      </div>
      {error ? (
        <div role="alert">
          <Card className="space-y-3">
            <p className="text-sm text-rose-500">{error}</p>
            <Button variant="secondary" onClick={() => window.location.reload()}>Retry</Button>
          </Card>
        </div>
      ) : (
        <>
          {mismatches.length > 0 && (
            <Card className="flex items-start gap-3 border-amber-500/40 bg-amber-500/5">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-500" />
              <div>
                <h2 className="font-semibold">
                  {mismatches.length} nominee{mismatches.length === 1 ? "" : "s"} need review
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  These names do not match an accepted beneficiary. Update the
                  institution directly if its nomination is out of date.
                </p>
              </div>
            </Card>
          )}
          {assets.length === 0 ? (
            <Card className="text-sm text-[var(--text-secondary)]">No vault assets to check yet.</Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {assets.map((asset) => (
                <Card key={asset.id} className="space-y-3">
                  <div className="flex items-start gap-2">
                    {asset.nominee && asset.matchesPlan ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                    ) : (
                      <AlertTriangle className={`mt-0.5 size-4 shrink-0 ${asset.nominee ? "text-rose-500" : "text-[var(--text-secondary)]"}`} />
                    )}
                    <div className="min-w-0">
                      <h2 className="font-semibold">{asset.name}</h2>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        {asset.nominee
                          ? `Institution nominee: ${asset.nominee}`
                          : "No institutional nominee recorded"}
                      </p>
                      {asset.nominee && (
                        <p className={`mt-1 text-xs ${asset.matchesPlan ? "text-emerald-500" : "text-rose-500"}`}>
                          {asset.matchesPlan ? "Matches an accepted beneficiary" : "Does not match an accepted beneficiary"}
                        </p>
                      )}
                    </div>
                  </div>
                  <Link
                    href={`/dashboard/vault/${asset.id}`}
                    className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--accent-hover)] hover:underline"
                  >
                    {asset.nominee ? "Review record" : "Record institutional nominee"}
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
