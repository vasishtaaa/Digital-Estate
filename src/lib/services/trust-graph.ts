import { getDbRepo } from "@/lib/db/repository";
import { ASSET_CATEGORY_LABELS, type Profile } from "@/types/database";

export interface TrustGraphNode {
  id: string;
  type: "owner" | "asset" | "beneficiary" | "verifier" | "request";
  label: string;
  subtitle: string;
  status: string;
  position: { x: number; y: number };
  details: Record<string, string>;
  problem?: {
    severity: "critical" | "warning";
    title: string;
    description: string;
    href: string;
  };
}

export interface TrustGraphEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  animated?: boolean;
  tone?: "emerald" | "amber" | "zinc" | "rose";
}

export interface TrustGraphData {
  estateId: string;
  estateName: string;
  viewerScope: "owner" | "beneficiary" | "verifier";
  nodes: TrustGraphNode[];
  edges: TrustGraphEdge[];
}

export async function buildScopedTrustGraph(
  estateId: string,
  viewer: Profile
): Promise<TrustGraphData> {
  const repo = getDbRepo();
  const estate = await repo.getEstateById(estateId);
  if (!estate) throw new Error("Estate not found.");

  const ownerProfile = await repo.getProfileById(estate.owner_id);
  const ownerName = ownerProfile?.full_name || "Estate Owner";

  const isOwner = estate.owner_id === viewer.id;
  const beneficiaries = await repo.listBeneficiariesByEstate(estate.id);
  const verifiers = await repo.listVerifiersByEstate(estate.id);
  const assets = await repo.listAssetsByEstate(estate.id);
  const permissions = await repo.listAssetPermissionsByEstate(estate.id);
  const requests = await repo.listAccessRequestsByEstate(estate.id);

  const myBeneficiary = beneficiaries.find(
    (b) =>
      b.status === "accepted" &&
      (b.user_id === viewer.id || b.email.toLowerCase() === viewer.email.toLowerCase())
  );
  const myVerifier = verifiers.find(
    (v) =>
      v.status === "accepted" &&
      (v.user_id === viewer.id || v.email.toLowerCase() === viewer.email.toLowerCase())
  );

  if (!isOwner && !myBeneficiary && !myVerifier) {
    throw new Error("Unauthorized: No trust relationship with this estate.");
  }

  const viewerScope: TrustGraphData["viewerScope"] = isOwner
    ? "owner"
    : myBeneficiary
      ? "beneficiary"
      : "verifier";

  const nodes: TrustGraphNode[] = [];
  const edges: TrustGraphEdge[] = [];

  // Root Estate Owner Node
  nodes.push({
    id: `owner-${estate.id}`,
    type: "owner",
    label: ownerName,
    subtitle: estate.name,
    status: estate.status,
    position: { x: 40, y: 200 },
    details: {
      Role: "Estate Owner",
      Estate: estate.name,
      Status: estate.status.replaceAll("_", " "),
    },
  });

  if (viewerScope === "owner") {
    // Column 1: Assets
    assets.forEach((asset, idx) => {
      const nodeId = `asset-${asset.id}`;
      nodes.push({
        id: nodeId,
        type: "asset",
        label: asset.name,
        subtitle: ASSET_CATEGORY_LABELS[asset.category],
        status: asset.sensitivity_level,
        position: { x: 350, y: 40 + idx * 115 },
        details: {
          Category: ASSET_CATEGORY_LABELS[asset.category],
          Institution: asset.institution_name || "Personal Archive",
          Reference: asset.masked_reference || "Encrypted",
          Sensitivity: asset.sensitivity_level,
        },
      });
      edges.push({
        id: `e-owner-${asset.id}`,
        source: `owner-${estate.id}`,
        target: nodeId,
        label: "AES-256-GCM",
        tone: "emerald",
      });
    });

    // Column 2: Beneficiaries
    beneficiaries.forEach((ben, idx) => {
      const nodeId = `ben-${ben.id}`;
      nodes.push({
        id: nodeId,
        type: "beneficiary",
        label: ben.full_name,
        subtitle: `${ben.relationship} • Beneficiary`,
        status: ben.status,
        position: { x: 700, y: 40 + idx * 145 },
        details: {
          Role: "Beneficiary",
          Relationship: ben.relationship,
          Status: ben.status,
          Email: ben.email,
        },
      });
    });

    // Asset -> Beneficiary permission edges
    for (const perm of permissions) {
      edges.push({
        id: `e-perm-${perm.id}`,
        source: `asset-${perm.asset_id}`,
        target: `ben-${perm.beneficiary_id}`,
        label: perm.permission_level.replaceAll("_", " "),
        tone: "zinc",
      });
    }

    // Column 2 bottom: Verifiers
    const verifierBaseY = Math.max(320, 40 + beneficiaries.length * 145);
    verifiers.forEach((ver, idx) => {
      const nodeId = `ver-${ver.id}`;
      nodes.push({
        id: nodeId,
        type: "verifier",
        label: ver.full_name,
        subtitle: `${ver.relationship} • Trusted Verifier`,
        status: ver.status,
        position: { x: 700, y: verifierBaseY + idx * 130 },
        details: {
          Role: "Trusted Verifier",
          Relationship: ver.relationship,
          Status: ver.status,
          Access: "No automatic vault decryption",
        },
      });
      edges.push({
        id: `e-owner-ver-${ver.id}`,
        source: `owner-${estate.id}`,
        target: nodeId,
        label: "Verifies emergencies",
        tone: "amber",
      });
    });

    // Requests
    requests.forEach((req, idx) => {
      const nodeId = `req-${req.id}`;
      nodes.push({
        id: nodeId,
        type: "request",
        label: `Request: ${req.reason.replaceAll("_", " ")}`,
        subtitle: `Status: ${req.status.replaceAll("_", " ")}`,
        status: req.status,
        position: { x: 1030, y: 80 + idx * 140 },
        details: {
          Reason: req.reason.replaceAll("_", " "),
          Status: req.status.replaceAll("_", " "),
          RequiredApprovals: String(req.required_approvals_snapshot),
        },
      });
      edges.push({
        id: `e-ben-req-${req.id}`,
        source: `ben-${req.beneficiary_id}`,
        target: nodeId,
        label: "Submitted",
        animated: req.status !== "cancelled" && req.status !== "rejected",
        tone: req.status === "access_granted" ? "emerald" : "amber",
      });
    });
  } else if (viewerScope === "beneficiary" && myBeneficiary) {
    // Strictly show ONLY assets assigned to THIS beneficiary
    const myPerms = permissions.filter((p) => p.beneficiary_id === myBeneficiary.id);
    const myAssetIds = new Set(myPerms.map((p) => p.asset_id));
    const myAssets = assets.filter((a) => myAssetIds.has(a.id));

    const benNodeId = `ben-${myBeneficiary.id}`;
    nodes.push({
      id: benNodeId,
      type: "beneficiary",
      label: myBeneficiary.full_name,
      subtitle: `${myBeneficiary.relationship} • Your Role`,
      status: myBeneficiary.status,
      position: { x: 680, y: 180 },
      details: {
        Role: "Beneficiary (You)",
        Relationship: myBeneficiary.relationship,
        Status: myBeneficiary.status,
      },
    });

    myAssets.forEach((asset, idx) => {
      const nodeId = `asset-${asset.id}`;
      const perm = myPerms.find((p) => p.asset_id === asset.id);
      nodes.push({
        id: nodeId,
        type: "asset",
        label: asset.name,
        subtitle: ASSET_CATEGORY_LABELS[asset.category],
        status: perm?.permission_level ?? "assigned",
        position: { x: 350, y: 60 + idx * 120 },
        details: {
          Category: ASSET_CATEGORY_LABELS[asset.category],
          Permission: perm?.permission_level.replaceAll("_", " ") ?? "assigned",
        },
      });
      edges.push({
        id: `e-owner-${asset.id}`,
        source: `owner-${estate.id}`,
        target: nodeId,
        label: "Protected asset",
        tone: "emerald",
      });
      edges.push({
        id: `e-perm-${asset.id}`,
        source: nodeId,
        target: benNodeId,
        label: perm?.permission_level.replaceAll("_", " ") ?? "assigned",
        tone: "zinc",
      });
    });

    requests
      .filter((r) => r.beneficiary_id === myBeneficiary.id)
      .forEach((req, idx) => {
        const nodeId = `req-${req.id}`;
        nodes.push({
          id: nodeId,
          type: "request",
          label: `Your Request (${req.reason.replaceAll("_", " ")})`,
          subtitle: req.status.replaceAll("_", " "),
          status: req.status,
          position: { x: 980, y: 140 + idx * 120 },
          details: {
            Status: req.status.replaceAll("_", " "),
            RequiredApprovals: String(req.required_approvals_snapshot),
          },
        });
        edges.push({
          id: `e-ben-req-${req.id}`,
          source: benNodeId,
          target: nodeId,
          label: "Emergency request",
          animated: true,
          tone: "amber",
        });
      });
  } else if (viewerScope === "verifier" && myVerifier) {
    // Verifiers see committee structure & verification requests ONLY — zero private asset metadata!
    nodes.push({
      id: `ver-${myVerifier.id}`,
      type: "verifier",
      label: myVerifier.full_name,
      subtitle: "Your Trusted Verifier Seat",
      status: myVerifier.status,
      position: { x: 370, y: 200 },
      details: {
        Role: "Trusted Verifier (You)",
        VaultPrivacy: "Zero access to owner encrypted files",
      },
    });
    edges.push({
      id: `e-owner-ver`,
      source: `owner-${estate.id}`,
      target: `ver-${myVerifier.id}`,
      label: "Independent review",
      tone: "amber",
    });

    requests.forEach((req, idx) => {
      const nodeId = `req-${req.id}`;
      nodes.push({
        id: nodeId,
        type: "request",
        label: `Verification Case`,
        subtitle: `${req.reason.replaceAll("_", " ")} • ${req.status.replaceAll("_", " ")}`,
        status: req.status,
        position: { x: 700, y: 120 + idx * 130 },
        details: {
          Reason: req.reason.replaceAll("_", " "),
          Status: req.status.replaceAll("_", " "),
          RequiredApprovals: String(req.required_approvals_snapshot),
        },
      });
      edges.push({
        id: `e-ver-req-${req.id}`,
        source: `ver-${myVerifier.id}`,
        target: nodeId,
        label: "Reviews evidence",
        animated: ["awaiting_verification", "under_review"].includes(req.status),
        tone: "emerald",
      });
    });
  }

  return {
    estateId: estate.id,
    estateName: estate.name,
    viewerScope,
    nodes,
    edges,
  };
}
