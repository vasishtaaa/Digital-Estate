import React from "react";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { DemoControlPanel } from "@/components/demo/demo-control-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Demo Evaluation Lab" };

export default function DemoPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      <PublicHeader />
      <main className="flex-1 mx-auto max-w-6xl w-full px-4 sm:px-6 py-10">
        <DemoControlPanel />
      </main>
      <PublicFooter />
    </div>
  );
}
