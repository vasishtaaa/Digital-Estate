import { WorkspaceLoader } from "@/components/layout/workspace-loader";

export default function Loading() {
  return <main className="grid min-h-[70svh] place-items-center"><WorkspaceLoader label="Opening your workspace…" /></main>;
}
