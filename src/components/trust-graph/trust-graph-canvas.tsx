"use client";

import "@xyflow/react/dist/style.css";
import { useMemo, useRef, useState } from "react";
import {
  ReactFlow, Controls, MiniMap, Handle, Position, MarkerType,
  type Node, type Edge, type NodeProps,
} from "@xyflow/react";
import { ShieldAlert, ShieldCheck, UserCheck, Users, Vault } from "lucide-react";
import type { TrustGraphData, TrustGraphNode } from "@/lib/services/trust-graph";
import { Button } from "@/components/ui/button";
import { Seal } from "@/components/ui/seal";
import { StatusPill, type BadgeTone } from "@/components/ui";
import { cn } from "@/lib/utils";

const nodeStyles = {
  owner: { label: "Owner", icon: ShieldCheck, mark: "rounded-full bg-accent-soft text-accent", color: "var(--accent)", tone: "emerald" },
  asset: { label: "Asset", icon: Vault, mark: "rounded-sm bg-info-soft text-info", color: "var(--info)", tone: "sky" },
  beneficiary: { label: "Beneficiary", icon: Users, mark: "rounded-full bg-accent-soft text-accent", color: "var(--accent)", tone: "emerald" },
  verifier: { label: "Verifier", icon: UserCheck, mark: "rounded-md bg-brass-soft text-brass", color: "var(--brass)", tone: "amber" },
  request: { label: "Request", icon: ShieldAlert, mark: "rounded-none bg-danger-soft text-danger", color: "var(--danger)", tone: "rose" },
} satisfies Record<TrustGraphNode["type"], { label: string; icon: typeof Vault; mark: string; color: string; tone: BadgeTone }>;

const edgeColors = { emerald: "var(--accent)", amber: "var(--brass)", zinc: "var(--ink-muted)", rose: "var(--danger)" };
type NodeData = TrustGraphNode & Record<string, unknown> & { inspect: (nodeId: string, keyboard: boolean) => void };

function TrustNodeCard({ data, selected }: NodeProps<Node<NodeData>>) {
  const style = nodeStyles[data.type];
  const Icon = style.icon;
  const sealState = data.status === "access_released" ? "unsealed" : data.status === "active" ? "sealed" : "pending";

  return (
    <div className={cn("w-56 rounded-xl border border-line-strong bg-surface shadow-(--shadow-1)", selected && "border-accent")}>
      <Handle type="target" position={Position.Left} className="size-2 border-surface bg-accent" />
      <button
        type="button"
        aria-label={`Inspect ${style.label.toLowerCase()} ${data.label}`}
        className="nodrag flex w-full min-w-0 items-center gap-2.5 rounded-xl p-3 text-left hover:bg-surface-muted"
        onClick={(event) => data.inspect(data.id, event.detail === 0)}
      >
        {data.type === "owner" ? <Seal state={sealState} decorative /> : (
          <span className={cn("grid size-9 shrink-0 place-items-center", style.mark)}>
            <Icon aria-hidden className="size-4" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-ink-muted">{style.label}</span>
          <span className="block truncate text-sm font-semibold">{data.label}</span>
          {data.status && <span className="block truncate text-xs text-ink-muted">{data.status.replaceAll("_", " ")}</span>}
        </span>
      </button>
      <Handle type="source" position={Position.Right} className="size-2 border-surface bg-accent" />
    </div>
  );
}
const nodeTypes = { trustNode: TrustNodeCard };

const detailsLabel = { RequiredApprovals: "Required approvals", VaultPrivacy: "Vault access" };

export function TrustGraphCanvas({ graph, heightClass = "h-[540px]", showMiniMap = true }: {
  graph: TrustGraphData; heightClass?: string; showMiniMap?: boolean;
}) {
  const [view, setView] = useState<"graph" | "list">("graph");
  const [selectedId, setSelectedId] = useState(graph.nodes[0]?.id);
  const inspector = useRef<HTMLElement>(null);
  const selected = graph.nodes.find((node) => node.id === selectedId);
  const allTypes = [...new Set(graph.nodes.map((node) => node.type))];
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));

  const flowNodes: Node<NodeData>[] = useMemo(() => graph.nodes.map((node) => ({
    id: node.id,
    type: "trustNode",
    position: node.position,
    data: { ...node, inspect: (nodeId, keyboard) => {
      setSelectedId(nodeId);
      if (keyboard) requestAnimationFrame(() => inspector.current?.focus());
    } },
  })), [graph.nodes]);

  const flowEdges: Edge[] = useMemo(() => graph.edges.map((edge) => {
    const color = edgeColors[edge.tone ?? "zinc"];
    return {
      id: edge.id, source: edge.source, target: edge.target, label: edge.label,
      markerEnd: { type: MarkerType.ArrowClosed, color },
      style: { stroke: color, strokeWidth: 1.75 },
      labelStyle: { fill: "var(--ink)", fontSize: 11, fontWeight: 500 },
      labelBgStyle: { fill: "var(--surface)" },
    };
  }), [graph.edges]);

  return (
    <section className="space-y-4" aria-label="Estate relationships">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Relationship view" className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={view === "graph" ? "outline" : "secondary"} aria-pressed={view === "graph"} onClick={() => setView("graph")}>Graph view</Button>
          <Button type="button" size="sm" variant={view === "list" ? "outline" : "secondary"} aria-pressed={view === "list"} onClick={() => setView("list")}>List view</Button>
        </div>
        <ul aria-label="Legend" className="flex flex-wrap gap-2">
          {allTypes.map((type) => <li key={type}><StatusPill tone={nodeStyles[type].tone}>{nodeStyles[type].label}</StatusPill></li>)}
        </ul>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(15rem,1fr)]">
        {view === "graph" ? (
          <div className={cn("relative min-w-0 overflow-hidden rounded-xl border border-line bg-surface-muted [&_.react-flow__attribution]:bg-surface! [&_.react-flow__attribution_a]:text-ink-muted!", heightClass)}>
            <ReactFlow<Node<NodeData>>
              nodes={flowNodes} edges={flowEdges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.27 }}
              nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} edgesFocusable={false}
            >
              <Controls position="top-left" showInteractive={false} />
              {showMiniMap && <MiniMap<Node<NodeData>> position="bottom-left" pannable zoomable className="!hidden lg:!block" nodeColor={(node) => nodeStyles[node.data.type].color} />}
            </ReactFlow>
          </div>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface px-4" aria-label="List of estate relationships">
            {graph.nodes.map((node) => {
              const related = graph.edges.filter(({ source, target }) => source === node.id || target === node.id);
              return (
                <li key={node.id} className="space-y-1 py-2">
                  <Button type="button" size="sm" variant="ghost" className="justify-start text-left" onClick={(event) => {
                    setSelectedId(node.id);
                    if (event.detail === 0) requestAnimationFrame(() => inspector.current?.focus());
                  }}>
                    {node.label}<span className="text-ink-muted">· {nodeStyles[node.type].label}</span>
                  </Button>
                  {related.length > 0 && <ul className="ml-3 space-y-1 border-l border-line pl-3 text-sm text-ink-muted">
                    {related.map((edge) => <li key={edge.id}>{edge.label} · {nodes.get(edge.source === node.id ? edge.target : edge.source)?.label ?? "Estate record"}</li>)}
                  </ul>}
                </li>
              );
            })}
          </ul>
        )}

        <aside ref={inspector} tabIndex={-1} aria-label="Relationship details" className="min-w-0 self-start rounded-xl border border-line bg-surface p-4">
          <h2 className="font-serif text-xl font-semibold">Relationship details</h2>
          {selected ? (
            <div className="mt-3 space-y-2">
              <StatusPill tone={nodeStyles[selected.type].tone}>{nodeStyles[selected.type].label}</StatusPill>
              <p className="break-words font-semibold">{selected.label}</p>
              <p className="break-words text-sm text-ink-muted">{selected.subtitle}</p>
              <dl className="divide-y divide-line text-sm">
                {Object.entries(selected.details).map(([key, value]) => (
                  <div className="flex justify-between gap-2 py-2" key={key}>
                    <dt className="shrink-0 text-ink-muted">{detailsLabel[key as keyof typeof detailsLabel] ?? key}</dt>
                    <dd className="min-w-0 break-words text-right">{key === "Email" ? `····${value.slice(-4)}` : value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : <p className="mt-2 text-sm text-ink-muted">Choose a record to see how it is connected.</p>}
        </aside>
      </div>
    </section>
  );
}
