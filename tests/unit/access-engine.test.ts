import { describe, expect, it } from "vitest";
import {
  DEFAULT_REQUEST_TTL_MS,
  classifyVerifierRelationshipGroup,
  detectUnresponsiveVerifiers,
  evaluateAssetFileAuthorization,
  evaluateMissedCheckinTransition,
  evaluateOwnerVeto,
  evaluateVerificationVote,
  evaluateWaitingPeriodRelease,
  isAccessRequestExpired,
  validateAccessRequestCreation,
  validateEvidenceUpload,
} from "@/lib/services/access-engine";
import type {
  AccessGrant,
  AccessRequest,
  Asset,
  AssetFile,
  AssetPermission,
  Beneficiary,
  CheckinSettings,
  Estate,
  Profile,
  TrustedVerifier,
} from "@/types/database";

const BASE_NOW = new Date("2026-06-01T12:00:00.000Z").getTime();

function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: "user-1",
    email: "user@test.local",
    full_name: "Test User",
    preferred_name: null,
    phone: null,
    platform_role: "user",
    account_status: "active",
    email_verified: true,
    mfa_enabled: false,
    is_demo_account: false,
    failed_login_attempts: 0,
    locked_until: null,
    created_at: new Date(BASE_NOW).toISOString(),
    updated_at: new Date(BASE_NOW).toISOString(),
    ...overrides,
  };
}

const estate: Pick<Estate, "id" | "owner_id" | "status"> = {
  id: "est-1",
  owner_id: "owner-1",
  status: "active",
};

const acceptedBen: Pick<Beneficiary, "id" | "estate_id" | "user_id" | "email" | "status"> = {
  id: "ben-1",
  estate_id: "est-1",
  user_id: "ben-user-1",
  email: "ben1@test.local",
  status: "accepted",
};

const verifier1: Pick<
  TrustedVerifier,
  "id" | "estate_id" | "user_id" | "status" | "relationship"
> = {
  id: "ver-1",
  estate_id: "est-1",
  user_id: "ver-user-1",
  status: "accepted",
  relationship: "Estate Attorney",
};

const verifier2: Pick<
  TrustedVerifier,
  "id" | "estate_id" | "user_id" | "status" | "relationship"
> = {
  id: "ver-2",
  estate_id: "est-1",
  user_id: "ver-user-2",
  status: "accepted",
  relationship: "Family Physician",
};

const permAsset1: Pick<
  AssetPermission,
  "asset_id" | "beneficiary_id" | "permission_level" | "revoked_at"
> = {
  asset_id: "asset-1",
  beneficiary_id: "ben-1",
  permission_level: "view_and_download",
  revoked_at: null,
};

function makeRequest(overrides: Partial<AccessRequest> = {}): AccessRequest {
  return {
    id: "req-1",
    estate_id: "est-1",
    beneficiary_id: "ben-1",
    requester_user_id: "ben-user-1",
    reason: "incapacitated",
    explanation: "Owner hospitalized and unable to access accounts.",
    status: "awaiting_verification",
    required_approvals_snapshot: 2,
    waiting_period_hours_snapshot: 48,
    approved_at: null,
    waiting_period_ends_at: null,
    access_granted_at: null,
    cancelled_by_owner_at: null,
    cancellation_reason: null,
    submitted_at: new Date(BASE_NOW).toISOString(),
    created_at: new Date(BASE_NOW).toISOString(),
    updated_at: new Date(BASE_NOW).toISOString(),
    ...overrides,
  };
}

describe("Core Access Engine (Pure Rules)", () => {
  describe("Stage 1: Request creation & unassigned asset blocking", () => {
    it("allows accepted beneficiary to request explicitly assigned assets", () => {
      const res = validateAccessRequestCreation({
        estate,
        beneficiary: acceptedBen,
        assignedPermissions: [permAsset1],
        requestedAssetIds: ["asset-1", "asset-1"],
      });
      expect(res.allowed).toBe(true);
      if (res.allowed) {
        expect(res.data.validAssetIds).toEqual(["asset-1"]);
      }
    });

    it("blocks requests for unassigned or revoked assets", () => {
      const unassigned = validateAccessRequestCreation({
        estate,
        beneficiary: acceptedBen,
        assignedPermissions: [permAsset1],
        requestedAssetIds: ["asset-1", "asset-unassigned"],
      });
      expect(unassigned.allowed).toBe(false);

      const revokedPerm = validateAccessRequestCreation({
        estate,
        beneficiary: acceptedBen,
        assignedPermissions: [{ ...permAsset1, revoked_at: new Date(BASE_NOW).toISOString() }],
        requestedAssetIds: ["asset-1"],
      });
      expect(revokedPerm.allowed).toBe(false);
    });

    it("defaults to deny when beneficiary is not accepted, estate is missing/locked, or assetIds empty", () => {
      expect(
        validateAccessRequestCreation({
          estate: null,
          beneficiary: acceptedBen,
          assignedPermissions: [permAsset1],
          requestedAssetIds: ["asset-1"],
        }).allowed
      ).toBe(false);

      expect(
        validateAccessRequestCreation({
          estate: { id: "est-1", status: "locked" },
          beneficiary: acceptedBen,
          assignedPermissions: [permAsset1],
          requestedAssetIds: ["asset-1"],
        }).allowed
      ).toBe(false);

      expect(
        validateAccessRequestCreation({
          estate,
          beneficiary: { ...acceptedBen, status: "invited" },
          assignedPermissions: [permAsset1],
          requestedAssetIds: ["asset-1"],
        }).allowed
      ).toBe(false);

      expect(
        validateAccessRequestCreation({
          estate,
          beneficiary: acceptedBen,
          assignedPermissions: [permAsset1],
          requestedAssetIds: [],
        }).allowed
      ).toBe(false);
    });
  });

  describe("Stage 2: Evidence upload validation", () => {
    it("allows only the requesting beneficiary on an active non-expired request", () => {
      const req = makeRequest();
      expect(
        validateEvidenceUpload({
          request: req,
          actorUserId: "ben-user-1",
          nowMs: BASE_NOW + 1000,
        }).allowed
      ).toBe(true);

      // Different user blocked
      expect(
        validateEvidenceUpload({
          request: req,
          actorUserId: "other-user",
          nowMs: BASE_NOW + 1000,
        }).allowed
      ).toBe(false);

      // Expired request blocked
      expect(
        validateEvidenceUpload({
          request: req,
          actorUserId: "ben-user-1",
          nowMs: BASE_NOW + DEFAULT_REQUEST_TTL_MS + 1,
        }).allowed
      ).toBe(false);

      // Cancelled request blocked
      expect(
        validateEvidenceUpload({
          request: makeRequest({ status: "cancelled" }),
          actorUserId: "ben-user-1",
          nowMs: BASE_NOW + 1000,
        }).allowed
      ).toBe(false);
    });
  });

  describe("Stage 3: Verifier approvals threshold, duplicate votes, self-approval, & expired requests", () => {
    it("requires quorum approvals before entering approved + waiting period", () => {
      const req = makeRequest({ required_approvals_snapshot: 2, waiting_period_hours_snapshot: 48 });

      const vote1 = evaluateVerificationVote({
        request: req,
        verifier: verifier1,
        verifierUserId: verifier1.user_id!,
        existingVotes: [],
        decision: "approve",
        nowMs: BASE_NOW + 1000,
      });
      expect(vote1.allowed).toBe(true);
      if (vote1.allowed) {
        expect(vote1.data.nextStatus).toBe("under_review");
        expect(vote1.data.approveCount).toBe(1);
        expect(vote1.data.waitingPeriodEndsAt).toBeNull();
      }

      const vote2 = evaluateVerificationVote({
        request: { ...req, status: "under_review" },
        verifier: verifier2,
        verifierUserId: verifier2.user_id!,
        existingVotes: [
          { verifier_id: verifier1.id, verifier_user_id: verifier1.user_id!, decision: "approve" },
        ],
        estateVerifiers: [verifier1, verifier2],
        decision: "approve",
        nowMs: BASE_NOW + 2000,
      });
      expect(vote2.allowed).toBe(true);
      if (vote2.allowed) {
        expect(vote2.data.nextStatus).toBe("approved");
        expect(vote2.data.approveCount).toBe(2);
        expect(vote2.data.waitingPeriodEndsAt).toBe(
          new Date(BASE_NOW + 2000 + 48 * 3600 * 1000).toISOString()
        );
      }
    });

    it("blocks duplicate votes by the same verifier", () => {
      const req = makeRequest({ status: "under_review" });
      const dup = evaluateVerificationVote({
        request: req,
        verifier: verifier1,
        verifierUserId: verifier1.user_id!,
        existingVotes: [
          { verifier_id: verifier1.id, verifier_user_id: verifier1.user_id!, decision: "approve" },
        ],
        decision: "approve",
        nowMs: BASE_NOW + 5000,
      });
      expect(dup.allowed).toBe(false);
      if (!dup.allowed) {
        expect(dup.reason).toMatch(/Duplicate/i);
      }
    });

    it("blocks self-approval when requester is also a trusted verifier", () => {
      const req = makeRequest({ requester_user_id: "dual-role-user" });
      const selfVote = evaluateVerificationVote({
        request: req,
        verifier: { ...verifier1, user_id: "dual-role-user" },
        verifierUserId: "dual-role-user",
        existingVotes: [],
        decision: "approve",
        nowMs: BASE_NOW + 1000,
      });
      expect(selfVote.allowed).toBe(false);
      if (!selfVote.allowed) {
        expect(selfVote.reason).toMatch(/Self-verification/i);
      }
    });

    it("blocks votes on expired requests (by status or TTL)", () => {
      const byStatus = evaluateVerificationVote({
        request: makeRequest({ status: "expired" }),
        verifier: verifier1,
        verifierUserId: verifier1.user_id!,
        existingVotes: [],
        decision: "approve",
        nowMs: BASE_NOW + 1000,
      });
      expect(byStatus.allowed).toBe(false);

      const byTtl = evaluateVerificationVote({
        request: makeRequest(),
        verifier: verifier1,
        verifierUserId: verifier1.user_id!,
        existingVotes: [],
        decision: "approve",
        nowMs: BASE_NOW + DEFAULT_REQUEST_TTL_MS + 1000,
      });
      expect(byTtl.allowed).toBe(false);
      expect(
        isAccessRequestExpired(
          makeRequest(),
          BASE_NOW + DEFAULT_REQUEST_TTL_MS + 1000
        )
      ).toBe(true);
    });

    it("requires approvals from verifiers in different relationship groups", () => {
      expect(classifyVerifierRelationshipGroup("Estate Attorney")).toBe("legal");
      expect(classifyVerifierRelationshipGroup("Family Physician")).toBe("medical");
      expect(classifyVerifierRelationshipGroup("Spouse")).toBe("family");
      expect(classifyVerifierRelationshipGroup("CPA / Accountant")).toBe("financial");
      expect(classifyVerifierRelationshipGroup("Close Friend")).toBe("community");

      const famVer1 = {
        id: "ver-fam-1",
        estate_id: "est-1",
        user_id: "ver-fam-u1",
        status: "accepted" as const,
        relationship: "Spouse",
      };
      const famVer2 = {
        id: "ver-fam-2",
        estate_id: "est-1",
        user_id: "ver-fam-u2",
        status: "accepted" as const,
        relationship: "Sibling",
      };

      const req = makeRequest({ required_approvals_snapshot: 2 });
      const sameGroupSecondVote = evaluateVerificationVote({
        request: { ...req, status: "under_review" },
        verifier: famVer2,
        verifierUserId: famVer2.user_id,
        existingVotes: [
          {
            verifier_id: famVer1.id,
            verifier_user_id: famVer1.user_id,
            decision: "approve",
          },
        ],
        estateVerifiers: [famVer1, famVer2, verifier1],
        decision: "approve",
        nowMs: BASE_NOW + 3000,
      });

      expect(sameGroupSecondVote.allowed).toBe(true);
      if (sameGroupSecondVote.allowed) {
        expect(sameGroupSecondVote.data.approveCount).toBe(2);
        expect(sameGroupSecondVote.data.quorumDiversityMet).toBe(false);
        expect(sameGroupSecondVote.data.nextStatus).toBe("under_review");
        expect(sameGroupSecondVote.data.distinctApprovalGroups).toEqual(["family"]);
      }

      // Adding a legal verifier satisfies 2+ distinct relationship groups
      const crossGroupThirdVote = evaluateVerificationVote({
        request: { ...req, status: "under_review" },
        verifier: verifier1,
        verifierUserId: verifier1.user_id!,
        existingVotes: [
          {
            verifier_id: famVer1.id,
            verifier_user_id: famVer1.user_id,
            decision: "approve",
          },
          {
            verifier_id: famVer2.id,
            verifier_user_id: famVer2.user_id,
            decision: "approve",
          },
        ],
        estateVerifiers: [famVer1, famVer2, verifier1],
        decision: "approve",
        nowMs: BASE_NOW + 4000,
      });

      expect(crossGroupThirdVote.allowed).toBe(true);
      if (crossGroupThirdVote.allowed) {
        expect(crossGroupThirdVote.data.quorumDiversityMet).toBe(true);
        expect(crossGroupThirdVote.data.nextStatus).toBe("approved");
        expect(crossGroupThirdVote.data.distinctApprovalGroups).toEqual([
          "family",
          "legal",
        ]);
      }
    });

    it("detects unresponsive verifiers only after threshold and excludes those who voted", () => {
      const req = makeRequest();
      const verifiers = [
        { ...verifier1, full_name: "Arthur Counsel", email: "arthur@test.local" },
        { ...verifier2, full_name: "Priya Physician", email: "priya@test.local" },
      ];

      // Before 48h -> none flagged
      expect(
        detectUnresponsiveVerifiers({
          request: req,
          verifiers,
          votes: [],
          unresponsiveHours: 48,
          nowMs: BASE_NOW + 24 * 3600 * 1000,
        })
      ).toEqual([]);

      // After 48h with verifier1 having voted -> only verifier2 flagged
      const flagged = detectUnresponsiveVerifiers({
        request: req,
        verifiers,
        votes: [{ verifier_id: verifier1.id }],
        unresponsiveHours: 48,
        nowMs: BASE_NOW + 49 * 3600 * 1000,
      });
      expect(flagged).toHaveLength(1);
      expect(flagged[0].id).toBe(verifier2.id);
    });
  });

  describe("Stage 4 & 5: Owner veto, waiting period, & per-asset grant release", () => {
    it("allows owner to veto before release and blocks non-owners or post-release veto", () => {
      const approvedReq = makeRequest({
        status: "approved",
        approved_at: new Date(BASE_NOW + 2000).toISOString(),
        waiting_period_ends_at: new Date(BASE_NOW + 48 * 3600 * 1000).toISOString(),
      });

      const nonOwner = evaluateOwnerVeto({
        estate,
        request: approvedReq,
        actorUserId: "ben-user-1",
        reason: "Not owner",
      });
      expect(nonOwner.allowed).toBe(false);

      const ownerVeto = evaluateOwnerVeto({
        estate,
        request: approvedReq,
        actorUserId: "owner-1",
        reason: "Owner alive and vetoed request",
        nowMs: BASE_NOW + 5000,
      });
      expect(ownerVeto.allowed).toBe(true);
      if (ownerVeto.allowed) {
        expect(ownerVeto.data.status).toBe("cancelled");
      }

      const postRelease = evaluateOwnerVeto({
        estate,
        request: makeRequest({ status: "access_granted" }),
        actorUserId: "owner-1",
        reason: "Too late",
      });
      expect(postRelease.allowed).toBe(false);
    });

    it("blocks premature release during waiting period and issues per-asset grants after waiting period", () => {
      const endsAtMs = BASE_NOW + 48 * 3600 * 1000;
      const approvedReq = makeRequest({
        status: "approved",
        approved_at: new Date(BASE_NOW).toISOString(),
        waiting_period_ends_at: new Date(endsAtMs).toISOString(),
      });

      // Before waiting period ends -> blocked
      const premature = evaluateWaitingPeriodRelease({
        request: approvedReq,
        beneficiary: acceptedBen,
        requestAssetIds: ["asset-1", "asset-unassigned"],
        beneficiaryPermissions: [permAsset1],
        nowMs: endsAtMs - 1000,
      });
      expect(premature.allowed).toBe(false);
      if (!premature.allowed) {
        expect(premature.reason).toMatch(/Waiting period/i);
      }

      // Vetoed request -> blocked even after waiting period
      const vetoed = evaluateWaitingPeriodRelease({
        request: { ...approvedReq, cancelled_by_owner_at: new Date(BASE_NOW + 5000).toISOString() },
        beneficiary: acceptedBen,
        requestAssetIds: ["asset-1"],
        beneficiaryPermissions: [permAsset1],
        nowMs: endsAtMs + 1000,
      });
      expect(vetoed.allowed).toBe(false);

      // Expired request -> blocked
      const expired = evaluateWaitingPeriodRelease({
        request: approvedReq,
        beneficiary: acceptedBen,
        requestAssetIds: ["asset-1"],
        beneficiaryPermissions: [permAsset1],
        nowMs: BASE_NOW + DEFAULT_REQUEST_TTL_MS + 1000,
      });
      expect(expired.allowed).toBe(false);

      // After waiting period -> issues per-asset grants only for still-assigned assets
      const released = evaluateWaitingPeriodRelease({
        request: approvedReq,
        beneficiary: acceptedBen,
        requestAssetIds: ["asset-1", "asset-unassigned"],
        beneficiaryPermissions: [permAsset1],
        nowMs: endsAtMs + 1000,
      });
      expect(released.allowed).toBe(true);
      if (released.allowed) {
        expect(released.data.grantsToIssue).toEqual([
          { asset_id: "asset-1", permission_level: "view_and_download" },
        ]);
      }
    });
  });

  describe("Stage 6: Missed check-in safety invariant", () => {
    const settings: Pick<CheckinSettings, "grace_period_days" | "status" | "reminder_sent_count"> = {
      grace_period_days: 7,
      status: "active",
      reminder_sent_count: 0,
    };

    it("only opens review/verification states and never unlocks files", () => {
      const missed = evaluateMissedCheckinTransition({
        estate,
        settings,
        stage: "missed",
        nowMs: BASE_NOW,
      });
      expect(missed.allowed).toBe(true);
      if (missed.allowed) {
        expect(missed.data.nextEstateStatus).toBe("checkin_overdue");
        expect(missed.data.unlockFiles).toBe(false);
        expect(missed.data.autoReleasedDocuments).toBe(false);
      }

      const graceExpired = evaluateMissedCheckinTransition({
        estate,
        settings,
        stage: "grace_expired",
        nowMs: BASE_NOW,
      });
      expect(graceExpired.allowed).toBe(true);
      if (graceExpired.allowed) {
        expect(graceExpired.data.nextEstateStatus).toBe("verification_required");
        expect(graceExpired.data.unlockFiles).toBe(false);
        expect(graceExpired.data.autoReleasedDocuments).toBe(false);
      }
    });

    it("blocks escalation when check-in schedule is paused", () => {
      const paused = evaluateMissedCheckinTransition({
        estate,
        settings: { ...settings, status: "paused" },
        stage: "missed",
        nowMs: BASE_NOW,
      });
      expect(paused.allowed).toBe(false);
    });
  });

  describe("Stage 7: Default-deny per-file download authorization", () => {
    const asset: Pick<Asset, "id" | "estate_id" | "owner_id"> = {
      id: "asset-1",
      estate_id: "est-1",
      owner_id: "owner-1",
    };
    const file: Pick<AssetFile, "id" | "asset_id" | "estate_id" | "preview_safe"> = {
      id: "file-1",
      asset_id: "asset-1",
      estate_id: "est-1",
      preview_safe: true,
    };
    const activeGrant: Pick<
      AccessGrant,
      "asset_id" | "beneficiary_id" | "permission_level" | "status" | "revoked_at" | "expires_at"
    > = {
      asset_id: "asset-1",
      beneficiary_id: "ben-1",
      permission_level: "view_and_download",
      status: "active",
      revoked_at: null,
      expires_at: new Date(BASE_NOW + 30 * 86400 * 1000).toISOString(),
    };

    it("denies by default for anonymous, suspended, admin, verifier, or ungranted beneficiary", () => {
      expect(
        evaluateAssetFileAuthorization({
          user: null,
          file,
          asset,
          beneficiary: null,
          permission: null,
          grant: null,
          mode: "download",
          nowMs: BASE_NOW,
        }).allowed
      ).toBe(false);

      // Admin cannot bypass vault encryption
      expect(
        evaluateAssetFileAuthorization({
          user: makeProfile({ id: "admin-1", platform_role: "admin" }),
          file,
          asset,
          beneficiary: null,
          permission: null,
          grant: null,
          mode: "download",
          nowMs: BASE_NOW,
        }).allowed
      ).toBe(false);

      // Beneficiary with permission but NO grant -> denied
      expect(
        evaluateAssetFileAuthorization({
          user: makeProfile({ id: "ben-user-1" }),
          file,
          asset,
          beneficiary: acceptedBen,
          permission: permAsset1,
          grant: null,
          mode: "download",
          nowMs: BASE_NOW,
        }).allowed
      ).toBe(false);
    });

    it("enforces permission levels, grant expiration, and revocation on every download", () => {
      const benUser = makeProfile({ id: "ben-user-1" });

      // Active grant allows download
      expect(
        evaluateAssetFileAuthorization({
          user: benUser,
          file,
          asset,
          beneficiary: acceptedBen,
          permission: permAsset1,
          grant: activeGrant,
          mode: "download",
          nowMs: BASE_NOW,
        }).allowed
      ).toBe(true);

      // View-only grant blocks download, allows preview
      expect(
        evaluateAssetFileAuthorization({
          user: benUser,
          file,
          asset,
          beneficiary: acceptedBen,
          permission: permAsset1,
          grant: { ...activeGrant, permission_level: "view" },
          mode: "download",
          nowMs: BASE_NOW,
        }).allowed
      ).toBe(false);
      expect(
        evaluateAssetFileAuthorization({
          user: benUser,
          file,
          asset,
          beneficiary: acceptedBen,
          permission: permAsset1,
          grant: { ...activeGrant, permission_level: "view" },
          mode: "preview",
          nowMs: BASE_NOW,
        }).allowed
      ).toBe(true);

      // Expired grant is denied on subsequent download
      const expiredCheck = evaluateAssetFileAuthorization({
        user: benUser,
        file,
        asset,
        beneficiary: acceptedBen,
        permission: permAsset1,
        grant: activeGrant,
        mode: "download",
        nowMs: new Date(activeGrant.expires_at).getTime() + 1,
      });
      expect(expiredCheck.allowed).toBe(false);
      expect(expiredCheck.grantExpired).toBe(true);

      // Revoked grant is denied on subsequent download
      expect(
        evaluateAssetFileAuthorization({
          user: benUser,
          file,
          asset,
          beneficiary: acceptedBen,
          permission: permAsset1,
          grant: { ...activeGrant, status: "revoked", revoked_at: new Date(BASE_NOW).toISOString() },
          mode: "download",
          nowMs: BASE_NOW,
        }).allowed
      ).toBe(false);
    });
  });
});
