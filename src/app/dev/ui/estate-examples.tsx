"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { AssetCard } from "@/components/estate/asset-card";
import { AuditTimeline } from "@/components/estate/audit-timeline";
import { CheckInRing } from "@/components/estate/check-in-ring";
import { EmergencyCardView } from "@/components/estate/emergency-card-view";
import { EstateStatusRail } from "@/components/estate/estate-status-rail";
import { EvidenceList } from "@/components/estate/evidence-list";
import { PersonCard } from "@/components/estate/person-card";
import { ReadinessScore } from "@/components/estate/readiness-score";
import { RequestCard } from "@/components/estate/request-card";
import { Button, Section } from "@/components/ui";
import type { TrustGraphData } from "@/lib/services/trust-graph";

const TrustGraphCanvas = dynamic(() => import("@/components/trust-graph/trust-graph-canvas").then((module) => module.TrustGraphCanvas), { ssr: false });

const reference = Date.parse("2026-06-01T00:00:00Z");
const dueAt = "2026-06-08T10:00:00Z";
const submitted = "2026-05-31T09:00:00Z";
const examples = [
  { label: "Active", status: "active", dueAt },
  { label: "Missed", status: "checkin_overdue", dueAt: submitted },
  { label: "Grace", status: "checkin_overdue", graceEndsAt: "2026-06-02T10:00:00Z", dueAt: submitted },
  { label: "Verification", status: "verification_required" },
  { label: "Waiting", status: "verification_required", waitingEndsAt: "2026-06-02T10:00:00Z" },
  { label: "Released", status: "access_released" },
] as const;

const sampleGraph: TrustGraphData = {
  estateId: "sample",
  estateName: "Roy family archive",
  viewerScope: "owner",
  nodes: [
    { id: "owner", type: "owner", label: "Mira Roy", subtitle: "Roy family archive", status: "active", position: { x: 100, y: 100 }, details: { Role: "Estate owner" } },
    { id: "asset", type: "asset", label: "Family letter", subtitle: "Legacy message", status: "sealed", position: { x: 390, y: 10 }, details: { Category: "Personal message" } },
    { id: "person", type: "beneficiary", label: "Arjun Roy", subtitle: "Family", status: "accepted", position: { x: 390, y: 185 }, details: { Role: "Beneficiary" } },
  ],
  edges: [
    { id: "archive", source: "owner", target: "asset", label: "Sealed", tone: "emerald" },
    { id: "people", source: "owner", target: "person", label: "Beneficiary", tone: "amber" },
  ],
};

export function EstateExamples() {
  const [stage, setStage] = useState(0);

  return (
    <>
      <Section aria-labelledby="estate-workflow">
        <h2 id="estate-workflow">Estate workflow</h2>
        <div role="group" aria-label="Example estate state" className="flex flex-wrap gap-1">
          {examples.map(({ label }, index) => (
            <Button key={label} type="button" size="sm" variant={index === stage ? "outline" : "secondary"} aria-pressed={index === stage} onClick={() => setStage(index)}>{label}</Button>
          ))}
        </div>
        <EstateStatusRail {...examples[stage]} now={reference} />
        <div className="grid gap-4 lg:grid-cols-2">
          <CheckInRing dueAt={dueAt} intervalDays={14} now={reference} status="active" />
          <ReadinessScore report={{
            score: 75, maxScore: 100, tier: "Protected",
            disclaimer: "This checklist helps you organize your estate.",
            missingRequirements: ["Turn on two-step verification"],
            breakdown: [{ id: "mfa", label: "Two-step verification", points: 0, maxPoints: 5, completed: false, suggestion: "Turn on two-step verification", href: "/dashboard/settings" }],
          }} />
        </div>
      </Section>

      <Section aria-labelledby="archive-samples">
        <h2 id="archive-samples">Vault, people, and requests</h2>
        <AssetCard name="Family letter" category="personal_message" fileCount={2} sensitivity="high" updated={submitted} now={reference} href="/dashboard/vault" />
        <PersonCard name="Arjun Roy" relationship="Family" status="accepted" detail="Assigned to one file" />
        <RequestCard heading="Request from Arjun Roy" approvals={2} required={3} status="awaiting_verification" submitted={submitted} now={reference}>
          <EvidenceList items={[{ id: "evidence", filename: "Supporting letter.pdf", type: "other", bytes: 24013 }]} />
        </RequestCard>
      </Section>

      <Section aria-labelledby="graph-example">
        <h2 id="graph-example">Trust graph</h2>
        <TrustGraphCanvas graph={sampleGraph} heightClass="h-80" />
      </Section>

      <Section aria-labelledby="activity-example">
        <h2 id="activity-example">Activity history</h2>
        <AuditTimeline now={reference} logs={[{
          id: "sample-event", created_at: submitted, actor_id: null, estate_id: null, actor_email: "",
          actor_role: "owner", action: "checkin.confirmed", resource_type: "estate", resource_id: "",
          status: "success", metadata_json: { status: "active" }, ip_address: null,
        }]} />
      </Section>

      <Section aria-labelledby="emergency-example">
        <h2 id="emergency-example">Emergency card</h2>
        <EmergencyCardView preview card={{ preferredName: "Mira Roy", emergencyContactName: "Arjun Roy", bloodGroup: "O+", emergencyContactPhone: "+1 555 0100", updatedAt: submitted }} />
      </Section>
    </>
  );
}
