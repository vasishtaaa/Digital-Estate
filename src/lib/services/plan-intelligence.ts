import { classifyVerifierRelationshipGroup } from "@/lib/services/access-engine";
import type {
  Asset,
  AssetPermission,
  Beneficiary,
  CheckinSettings,
  TrustedVerifier,
} from "@/types/database";

const STALE_AFTER_DAYS = 365;

export interface PlanConflict {
  id: string;
  severity: "critical" | "warning";
  title: string;
  description: string;
  href: string;
  targetNodeId: string;
  penalty: number;
}

export interface PlanHealth {
  score: number;
  conflicts: PlanConflict[];
  staleAfterDays: number;
}

export interface PlanSimulationData {
  assets: Array<{ id: string; name: string }>;
  beneficiaries: Array<{
    id: string;
    name: string;
    status: Beneficiary["status"];
    hasAccount: boolean;
    assignedAssets: Array<{ id: string; name: string; permission: AssetPermission["permission_level"] }>;
  }>;
  acceptedVerifierCount: number;
  acceptedVerifiers: Array<{ name: string; group: string }>;
  acceptedVerifierGroups: string[];
  requiredApprovals: number;
  waitingPeriodHours: number;
  gracePeriodDays: number;
  nextCheckinDueAt: string | null;
}

export function calculatePlanHealth(input: {
  estateId: string;
  assets: Asset[];
  beneficiaries: Beneficiary[];
  permissions: AssetPermission[];
  verifiers: TrustedVerifier[];
  checkinSettings: CheckinSettings | null;
  nowMs?: number;
}): PlanHealth {
  const deliverableBeneficiaryIds = new Set(
    input.beneficiaries
      .filter((beneficiary) => beneficiary.status === "accepted" && beneficiary.user_id)
      .map((beneficiary) => beneficiary.id)
  );
  const activePermissions = input.permissions.filter(
    (permission) =>
      !permission.revoked_at &&
      deliverableBeneficiaryIds.has(permission.beneficiary_id)
  );
  const acceptedVerifiers = input.verifiers.filter((verifier) => verifier.status === "accepted");
  const requiredApprovals = input.checkinSettings?.required_verifier_approvals ?? 2;
  const conflicts: PlanConflict[] = [];

  for (const asset of input.assets) {
    const assigned = activePermissions.some(
      (permission) => permission.asset_id === asset.id
    );
    if (!assigned) {
      conflicts.push({
        id: `unassigned-${asset.id}`,
        severity: "critical",
        title: `Unassigned asset: ${asset.name}`,
        description: "No active beneficiary permission is configured for this asset.",
        href: "/dashboard/beneficiaries",
        targetNodeId: `asset-${asset.id}`,
        penalty: 15,
      });
    }

    const updatedAt = Date.parse(asset.updated_at);
    const ageDays = ((input.nowMs ?? Date.now()) - updatedAt) / 86_400_000;
    if (Number.isFinite(updatedAt) && ageDays > STALE_AFTER_DAYS) {
      conflicts.push({
        id: `stale-${asset.id}`,
        severity: "warning",
        title: `Review stale document: ${asset.name}`,
        description: `This vault record has not been updated in over ${STALE_AFTER_DAYS} days.`,
        href: `/dashboard/vault/${asset.id}`,
        targetNodeId: `asset-${asset.id}`,
        penalty: 5,
      });
    }
  }

  for (const beneficiary of input.beneficiaries) {
    if (!beneficiary.user_id) {
      conflicts.push({
        id: `no-account-${beneficiary.id}`,
        severity: "warning",
        title: `${beneficiary.full_name} has no linked account`,
        description: "This beneficiary has not linked an account and cannot sign in to receive access.",
        href: "/dashboard/beneficiaries",
        targetNodeId: `ben-${beneficiary.id}`,
        penalty: 8,
      });
    }
  }

  if (requiredApprovals > acceptedVerifiers.length) {
    conflicts.push({
      id: "verifier-shortfall",
      severity: "critical",
      title: "Verifier threshold exceeds the active verifier count",
      description: `The plan requires ${requiredApprovals} approvals, but only ${acceptedVerifiers.length} verifier${acceptedVerifiers.length === 1 ? " is" : "s are"} accepted.`,
      href: "/dashboard/verifiers",
      targetNodeId: acceptedVerifiers[0] ? `ver-${acceptedVerifiers[0].id}` : `owner-${input.estateId}`,
      penalty: 25,
    });
  }

  if (acceptedVerifiers.length === 1) {
    const verifier = acceptedVerifiers[0];
    conflicts.push({
      id: "single-verifier",
      severity: "warning",
      title: "Single point of failure in verification",
      description: `${verifier.full_name} is the only accepted verifier. Add an independent backup verifier.`,
      href: "/dashboard/verifiers",
      targetNodeId: `ver-${verifier.id}`,
      penalty: 15,
    });
  }

  const penalties = conflicts.reduce((total, conflict) => total + conflict.penalty, 0);
  return {
    score: Math.max(0, 100 - penalties),
    conflicts,
    staleAfterDays: STALE_AFTER_DAYS,
  };
}

export function buildPlanSimulationData(input: {
  assets: Asset[];
  beneficiaries: Beneficiary[];
  permissions: AssetPermission[];
  verifiers: TrustedVerifier[];
  checkinSettings: CheckinSettings | null;
}): PlanSimulationData {
  const assetsById = new Map(input.assets.map((asset) => [asset.id, asset]));
  const acceptedVerifiers = input.verifiers.filter((verifier) => verifier.status === "accepted");
  const requiredApprovals = input.checkinSettings?.required_verifier_approvals ?? 2;

  return {
    assets: input.assets.map(({ id, name }) => ({ id, name })),
    beneficiaries: input.beneficiaries.map((beneficiary) => ({
      id: beneficiary.id,
      name: beneficiary.full_name,
      status: beneficiary.status,
      hasAccount: Boolean(beneficiary.user_id),
      assignedAssets:
        beneficiary.status === "accepted" && beneficiary.user_id
          ? input.permissions
              .filter((permission) =>
                permission.beneficiary_id === beneficiary.id &&
                !permission.revoked_at &&
                assetsById.has(permission.asset_id)
              )
              .map((permission) => ({
                id: permission.asset_id,
                name: assetsById.get(permission.asset_id)!.name,
                permission: permission.permission_level,
              }))
          : [],
    })),
    acceptedVerifierCount: acceptedVerifiers.length,
    acceptedVerifiers: acceptedVerifiers.map((verifier) => ({
      name: verifier.full_name,
      group: classifyVerifierRelationshipGroup(verifier.relationship),
    })),
    acceptedVerifierGroups: [...new Set(
      acceptedVerifiers.map((verifier) =>
        classifyVerifierRelationshipGroup(verifier.relationship)
      )
    )],
    requiredApprovals,
    waitingPeriodHours: input.checkinSettings?.waiting_period_hours ?? 0,
    gracePeriodDays: input.checkinSettings?.grace_period_days ?? 0,
    nextCheckinDueAt: input.checkinSettings?.next_checkin_due_at ?? null,
  };
}
