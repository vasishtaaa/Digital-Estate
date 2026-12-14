"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ReactFlow,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
  type Node,
  type Edge,
  type NodeProps,
} from "@xyflow/react";
import {
  Shield,
  Vault,
  Users,
  UserCheck,
  ShieldAlert,
  Info,
} from "lucide-react";
import type { TrustGraphData, TrustGraphNode } from "@/lib/services/trust-graph";
import { Badge, Card } from "@/components/ui/primitives";

type CustomNodeData = TrustGraphNode & Record<string, unknown>;

const NODE_STYLES: Record<
  TrustGraphNode["type"],
  { border: string; iconBg: string; label: string }
> = {
  owner: {
    border: "border-emerald-500/60",
    iconBg: "bg-emerald-500/15 text-emerald-400",
    label: "Owner",
  },
  asset: {
    border: "border-sky-500/45",
    iconBg: "bg-sky-500/15 text-sky-400",
    label: "Asset",
  },
  beneficiary: {
    border: "border-teal-500/45",
    iconBg: "bg-teal-500/15 text-teal-400",
    label: "Beneficiary",
  },
  verifier: {
    border: "border-amber-500/50",
    iconBg: "bg-amber-500/15 text-amber-400",
    label: "Verifier",
  },
  request: {
    border: "border-rose-500/50",
    iconBg: "bg-rose-500/15 text-rose-400",
    label: "Request",
  },
};

function TrustNodeCard({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const style = NODE_STYLES[data.type] || NODE_STYLES.asset;
  const problemStyle =
    data.problem?.severity === "critical"
      ? "border-rose-500/80 bg-rose-500/5"
      : data.problem
        ? "border-amber-500/80 bg-amber-500/5"
        : "";
  const statusColor =
    data.problem?.severity === "critical"
      ? "text-rose-400"
      : data.problem
        ? "text-amber-400"
        : "text-emerald-400";
  const Icon =
    data.type === "owner"
      ? Shield
      : data.type === "asset"
        ? Vault
        : data.type === "beneficiary"
          ? Users
          : data.type === "verifier"
            ? UserCheck
            : ShieldAlert;

  return (
    <div
      className={`w-56 rounded-xl border bg-[var(--surface)] p-3 shadow-lg transition-all ${style.border} ${problemStyle} ${selected && !data.problem ? "ring-2 ring-emerald-500" : ""}`}
    >
      <Handle type="target" position={Position.Left} className="!bg-emerald-500 !w-2 !h-2" />
      <div className="flex items-start gap-2.5">
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${style.iconBg}`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {style.label}
            </span>
            <span className={`text-[10px] truncate max-w-[85px] ${statusColor}`}>
              {String(data.status).replaceAll("_", " ")}
            </span>
          </div>
          <p className="text-xs font-semibold text-[var(--text-primary)] truncate mt-0.5">
            {data.label}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] truncate">
            {data.subtitle}
          </p>
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="!bg-emerald-500 !w-2 !h-2" />
    </div>
  );
}

const nodeTypes = { trustNode: TrustNodeCard };

export function TrustGraphCanvas({
  graph,
  heightClass = "h-[540px]",
  showMiniMap = true,
}: {
  graph: TrustGraphData;
  heightClass?: string;
  showMiniMap?: boolean;
}) {
  const [selectedNode, setSelectedNode] = useState<TrustGraphNode | null>(
    graph.nodes[0] ?? null
  );

  const flowNodes: Node<CustomNodeData>[] = useMemo(
    () =>
      graph.nodes.map((n) => ({
        id: n.id,
        type: "trustNode",
        position: n.position,
        data: { ...n },
      })),
    [graph.nodes]
  );

  const flowEdges: Edge[] = useMemo(
    () =>
      graph.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        animated: Boolean(e.animated),
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color:
            e.tone === "emerald"
              ? "#10b981"
              : e.tone === "amber"
                ? "#f59e0b"
                : "#71717a",
        },
        style: {
          stroke:
            e.tone === "emerald"
              ? "#10b981"
              : e.tone === "amber"
                ? "#f59e0b"
                : "#52525b",
          strokeWidth: 1.75,
        },
        labelStyle: {
          fill: "#a1a1aa",
          fontSize: 10,
          fontWeight: 500,
        },
        labelBgStyle: {
          fill: "#18181b",
          fillOpacity: 0.9,
        },
      })),
    [graph.edges]
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
      <div
        className={`xl:col-span-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] overflow-hidden relative ${heightClass}`}
      >
        <div className="absolute top-3 left-3 z-10 rounded-md border border-[var(--border)] bg-[var(--surface)]/95 px-2.5 py-1 text-[11px] font-mono text-emerald-500">
          SCOPED VIEW · {graph.viewerScope.toUpperCase()}
        </div>
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.32 }}
          onNodeClick={(_evt, node) =>
            setSelectedNode(node.data as unknown as TrustGraphNode)
          }
        >
          <Controls position="top-left" style={{ marginTop: 40 }} />
          {showMiniMap && (
            <MiniMap
              position="bottom-left"
              pannable
              zoomable
              nodeColor={(n) => {
                const t = (n.data as unknown as TrustGraphNode)?.type;
                if (t === "owner") return "#10b981";
                if (t === "asset") return "#38bdf8";
                if (t === "beneficiary") return "#14b8a6";
                if (t === "verifier") return "#f59e0b";
                return "#fb7185";
              }}
              style={{
                width: 140,
                height: 92,
                backgroundColor: "var(--surface)",
                border: "1px solid var(--border)",
              }}
            />
          )}
        </ReactFlow>
      </div>

      <Card className="flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            <Info className="w-3.5 h-3.5 text-emerald-500" />
            Node Inspector
          </div>
          {selectedNode ? (
            <div className="space-y-3">
              <div>
                <Badge tone="zinc">{selectedNode.type.toUpperCase()}</Badge>
                <h4 className="text-base font-semibold text-[var(--text-primary)] mt-2">
                  {selectedNode.label}
                </h4>
                <p className="text-xs text-[var(--text-secondary)]">
                  {selectedNode.subtitle}
                </p>
              </div>
              <dl className="space-y-2 border-t border-[var(--border)] pt-3">
                {Object.entries(selectedNode.details).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-2 text-xs">
                    <dt className="text-[var(--text-secondary)]">{k}</dt>
                    <dd className="font-medium text-[var(--text-primary)] text-right">
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
              {selectedNode.problem && (
                <div className="space-y-2 rounded-lg border border-rose-500/30 bg-rose-500/5 p-3">
                  <p className="text-xs font-semibold text-rose-400">
                    {selectedNode.problem.title}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {selectedNode.problem.description}
                  </p>
                  <Link
                    href={selectedNode.problem.href}
                    className="inline-flex min-h-11 items-center text-xs font-semibold text-[var(--accent-hover)] hover:underline"
                    onClick={(event) => event.stopPropagation()}
                  >
                    Fix this issue →
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)]">
              Click any node in the graph to inspect permitted relationship metadata.
            </p>
          )}
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-[11px] text-[var(--text-secondary)] leading-relaxed">
          Permission isolation enforced: graph nodes and edges are filtered server-side
          to your active estate role. Unauthorized asset metadata is never transmitted.
        </div>
      </Card>
    </div>
  );
}
