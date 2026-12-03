import type {
  Asset,
  AssetPermission,
  Beneficiary,
  CheckinSettings,
  EmergencyCard,
  Profile,
  TrustedVerifier,
} from "@/types/database";

export interface ReadinessItem {
  id: string;
  label: string;
  points: number;
  maxPoints: number;
  completed: boolean;
  suggestion: string;
  href: string;
}

export interface ReadinessReport {
  score: number;
  maxScore: 100;
  tier: "Foundation" | "Developing" | "Protected" | "Resilient";
  disclaimer: string;
  breakdown: ReadinessItem[];
  missingRequirements: string[];
}

export function calculateEstateReadiness(input: {
  owner: Profile;
  assets: Asset[];
  beneficiaries: Beneficiary[];
  permissions: AssetPermission[];
  verifiers: TrustedVerifier[];
  checkinSettings: CheckinSettings | null;
  emergencyCard: EmergencyCard | null;
}): ReadinessReport {
  const acceptedBeneficiaries = input.beneficiaries.filter(
    (b) => b.status === "accepted"
  );
  const acceptedVerifiers = input.verifiers.filter((v) => v.status === "accepted");
  const essentialAssets = input.assets.filter((a) => a.is_essential);
  const categories = new Set(input.assets.map((a) => a.category));

  // 1. Essential assets added (25 points)
  let assetsPts = 0;
  if (essentialAssets.length >= 1) assetsPts += 10;
  if (essentialAssets.length >= 2 || categories.size >= 2) assetsPts += 8;
  if (input.assets.length >= 3 && categories.size >= 3) assetsPts += 7;

  // 2. Beneficiaries assigned (25 points)
  let benPts = 0;
  if (input.beneficiaries.length >= 1) benPts += 8;
  if (acceptedBeneficiaries.length >= 1) benPts += 9;
  if (input.permissions.length >= 1) benPts += 8;

  // 3. Trusted verifiers appointed (20 points)
  let verPts = 0;
  const requiredApprovals = input.checkinSettings?.required_verifier_approvals ?? 2;
  if (input.verifiers.length >= 1) verPts += 6;
  if (acceptedVerifiers.length >= 1) verPts += 7;
  if (acceptedVerifiers.length >= requiredApprovals) verPts += 7;

  // 4. Periodic check-ins configured (15 points)
  let checkinPts = 0;
  if (input.checkinSettings) {
    checkinPts += 10;
    if (input.checkinSettings.status === "active") checkinPts += 5;
  }

  // 5. Security settings completed (15 points)
  let secPts = 0;
  if (input.owner.email_verified) secPts += 5;
  if (input.owner.mfa_enabled) secPts += 5;
  if (input.emergencyCard && input.emergencyCard.is_active) secPts += 5;

  const breakdown: ReadinessItem[] = [
    {
      id: "assets",
      label: "Essential assets documented",
      points: assetsPts,
      maxPoints: 25,
      completed: assetsPts === 25,
      suggestion:
        assetsPts === 25
          ? "3+ assets across multiple categories are encrypted in your vault."
          : "Add at least 3 essential assets across 3 distinct categories (e.g., Insurance, Property, Financial).",
      href: "/dashboard/vault",
    },
    {
      id: "beneficiaries",
      label: "Beneficiaries nominated & assigned",
      points: benPts,
      maxPoints: 25,
      completed: benPts === 25,
      suggestion:
        benPts === 25
          ? "Accepted beneficiaries have granular asset permissions."
          : "Invite a beneficiary, ensure they accept, and assign at least one asset permission.",
      href: "/dashboard/beneficiaries",
    },
    {
      id: "verifiers",
      label: "Trusted verifier quorum ready",
      points: verPts,
      maxPoints: 20,
      completed: verPts === 20,
      suggestion:
        verPts === 20
          ? `At least ${requiredApprovals} independent trusted verifiers have accepted.`
          : `Appoint and confirm at least ${requiredApprovals} independent trusted verifiers.`,
      href: "/dashboard/verifiers",
    },
    {
      id: "checkins",
      label: "Safety check-in schedule active",
      points: checkinPts,
      maxPoints: 15,
      completed: checkinPts === 15,
      suggestion:
        checkinPts === 15
          ? "Periodic Dead Man's Switch check-in schedule is active."
          : "Configure and activate your periodic safety check-in interval.",
      href: "/dashboard/checkins",
    },
    {
      id: "security",
      label: "Account security & emergency card",
      points: secPts,
      maxPoints: 15,
      completed: secPts === 15,
      suggestion:
        secPts === 15
          ? "Email verification, MFA, and QR emergency card are enabled."
          : "Verify your email, enable TOTP MFA in Settings, and configure your revocable Emergency Card.",
      href: "/dashboard/settings",
    },
  ];

  const score = breakdown.reduce((sum, item) => sum + item.points, 0);
  const tier: ReadinessReport["tier"] =
    score >= 85
      ? "Resilient"
      : score >= 60
        ? "Protected"
        : score >= 35
          ? "Developing"
          : "Foundation";

  return {
    score,
    maxScore: 100,
    tier,
    disclaimer:
      "Organizational readiness indicator only. DigitalEstate does not replace a legally binding will or provide legal/financial advice.",
    breakdown,
    missingRequirements: breakdown
      .filter((b) => !b.completed)
      .map((b) => b.suggestion),
  };
}
