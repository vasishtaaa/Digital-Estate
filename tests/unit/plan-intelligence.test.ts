import { describe, expect, it } from "vitest";
import {
  buildPlanSimulationData,
  calculatePlanHealth,
} from "@/lib/services/plan-intelligence";
import type {
  Asset,
  AssetPermission,
  Beneficiary,
  CheckinSettings,
  TrustedVerifier,
} from "@/types/database";

const NOW = new Date("2026-12-14T00:00:00.000Z").getTime();

function makeAsset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: "asset-1",
    estate_id: "estate-1",
    owner_id: "owner-1",
    name: "Insurance policy",
    category: "insurance_policy",
    description: "",
    institution_name: "",
    masked_reference: "",
    estimated_value: null,
    currency: "USD",
    access_conditions: "",
    sensitivity_level: "standard",
    is_essential: true,
    created_at: new Date(NOW).toISOString(),
    updated_at: new Date(NOW).toISOString(),
    ...overrides,
  };
}

function makeBeneficiary(overrides: Partial<Beneficiary> = {}): Beneficiary {
  return {
    id: "beneficiary-1",
    estate_id: "estate-1",
    owner_id: "owner-1",
    user_id: "user-1",
    full_name: "Alex Example",
    email: "alex@example.test",
    relationship: "Sibling",
    status: "accepted",
    invited_at: new Date(NOW).toISOString(),
    accepted_at: new Date(NOW).toISOString(),
    revoked_at: null,
    created_at: new Date(NOW).toISOString(),
    updated_at: new Date(NOW).toISOString(),
    ...overrides,
  };
}

function makePermission(overrides: Partial<AssetPermission> = {}): AssetPermission {
  return {
    id: "permission-1",
    estate_id: "estate-1",
    asset_id: "asset-1",
    beneficiary_id: "beneficiary-1",
    permission_level: "view_and_download",
    granted_by: "owner-1",
    revoked_at: null,
    created_at: new Date(NOW).toISOString(),
    updated_at: new Date(NOW).toISOString(),
    ...overrides,
  };
}

function makeVerifier(overrides: Partial<TrustedVerifier> = {}): TrustedVerifier {
  return {
    id: "verifier-1",
    estate_id: "estate-1",
    owner_id: "owner-1",
    user_id: "verifier-user-1",
    full_name: "Jordan Example",
    email: "jordan@example.test",
    relationship: "Estate attorney",
    status: "accepted",
    invited_at: new Date(NOW).toISOString(),
    accepted_at: new Date(NOW).toISOString(),
    revoked_at: null,
    created_at: new Date(NOW).toISOString(),
    updated_at: new Date(NOW).toISOString(),
    ...overrides,
  };
}

function makeCheckinSettings(
  overrides: Partial<CheckinSettings> = {}
): CheckinSettings {
  return {
    id: "checkins-1",
    estate_id: "estate-1",
    owner_id: "owner-1",
    interval_days: 30,
    interval_preset: "30",
    grace_period_days: 7,
    required_verifier_approvals: 2,
    waiting_period_hours: 48,
    next_checkin_due_at: new Date(NOW).toISOString(),
    last_checkin_at: null,
    grace_expires_at: null,
    reminder_sent_count: 0,
    status: "active",
    created_at: new Date(NOW).toISOString(),
    updated_at: new Date(NOW).toISOString(),
    ...overrides,
  };
}

describe("Plan intelligence", () => {
  it("flags unassigned/stale assets, missing beneficiary accounts, and verifier risks", () => {
    const report = calculatePlanHealth({
      estateId: "estate-1",
      assets: [
        makeAsset({
          updated_at: new Date(NOW - 366 * 86_400_000).toISOString(),
        }),
        makeAsset({ id: "asset-2", name: "Property deed" }),
      ],
      beneficiaries: [makeBeneficiary({ user_id: null })],
      permissions: [],
      verifiers: [makeVerifier()],
      checkinSettings: makeCheckinSettings(),
      nowMs: NOW,
    });

    expect(report.score).toBe(17);
    expect(report.conflicts.map(({ id }) => id)).toEqual([
      "unassigned-asset-1",
      "stale-asset-1",
      "unassigned-asset-2",
      "no-account-beneficiary-1",
      "verifier-shortfall",
      "single-verifier",
    ]);
  });

  it("counts only accepted, linked beneficiaries and active permissions as assigned", () => {
    const report = calculatePlanHealth({
      estateId: "estate-1",
      assets: [makeAsset()],
      beneficiaries: [
        makeBeneficiary({ status: "invited", user_id: null }),
        makeBeneficiary({ id: "beneficiary-2", user_id: "user-2" }),
      ],
      permissions: [makePermission({ beneficiary_id: "beneficiary-2" })],
      verifiers: [
        makeVerifier(),
        makeVerifier({
          id: "verifier-2",
          relationship: "Family physician",
        }),
      ],
      checkinSettings: makeCheckinSettings(),
      nowMs: NOW,
    });

    expect(report.conflicts.map(({ id }) => id)).toEqual([
      "no-account-beneficiary-1",
    ]);
  });

  it("projects only active, explicitly assigned assets for each beneficiary", () => {
    const data = buildPlanSimulationData({
      assets: [makeAsset(), makeAsset({ id: "asset-2", name: "Property deed" })],
      beneficiaries: [makeBeneficiary()],
      permissions: [
        makePermission(),
        makePermission({
          id: "permission-revoked",
          asset_id: "asset-2",
          revoked_at: new Date(NOW).toISOString(),
        }),
      ],
      verifiers: [],
      checkinSettings: null,
    });

    expect(data.beneficiaries[0].assignedAssets).toEqual([
      { id: "asset-1", name: "Insurance policy", permission: "view_and_download" },
    ]);
    expect(data.requiredApprovals).toBe(2);
  });
});
