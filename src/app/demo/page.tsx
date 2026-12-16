import React from "react";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { DemoControlPanel } from "@/components/demo/demo-control-panel";
import { Callout } from "@/components/ui/callout";

export const dynamic = "force-dynamic";
export const metadata = { title: "Demo Evaluation Lab" };

export default function DemoPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      <PublicHeader />
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-(--gutter) py-10">
        <Callout tone="warning" heading="Simulation">Explore the workflow with fictional estate records.</Callout>
        <DemoControlPanel />
      </main>
      <PublicFooter />
    </div>
  );
}
