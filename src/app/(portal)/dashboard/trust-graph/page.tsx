"use client";

import React, { useEffect, useState } from "react";
import { TrustGraphCanvas } from "@/components/trust-graph/trust-graph-canvas";
import { Card, Skeleton } from "@/components/ui/primitives";
import type { TrustGraphData } from "@/lib/services/trust-graph";

export default function TrustGraphPage() {
  const [graph, setGraph] = useState<TrustGraphData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/trust-graph")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setGraph(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Skeleton className="h-[600px] w-full" />;
  if (!graph) {
    return (
      <Card>
        <p className="text-sm text-[var(--text-secondary)]">
          Unable to load trust graph.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          DigitalEstate Trust Graph
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Interactive map of your estate owner seal, encrypted assets, beneficiaries,
          trusted verifiers, and emergency requests. Click any node to inspect details.
        </p>
      </div>
      <TrustGraphCanvas graph={graph} heightClass="h-[620px]" />
    </div>
  );
}
