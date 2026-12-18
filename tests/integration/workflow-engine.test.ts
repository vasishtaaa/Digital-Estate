import { auditIntegrity } from "@/lib/services/audit";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { backup, DatabaseSync } from "node:sqlite";
import { sealVaultRing } from "@/lib/security/vault-envelope";
import { approveFixture } from "../vault-fixture";
import { readVaultKeys } from "@/lib/security/env-validation";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getLocalDb, resetLocalDbConnectionForTests } from "@/lib/db/local-db";
import { getDbRepo } from "@/lib/db/repository";
import { authorizeAssetFileAccess, getPrimaryEstateForOwner } from "@/lib/services/access-control";
import { loginWithPassword, registerUser } from "@/lib/services/auth";
import {
  triggerVerificationWorkflowFromMissedCheckin,
  updateCheckinConfiguration,
} from "@/lib/services/checkins";
import {
  getSanitizedPublicEmergencyCard,
  upsertOwnerEmergencyCard,
} from "@/lib/services/emergency-card";
import {
  createEncryptedLegacyMessage,
  decryptLegacyMessageForUser,
} from "@/lib/services/legacy";
import {
  assignAssetPermission,
  inviteBeneficiary,
  inviteTrustedVerifier,
  respondToInvitation,
} from "@/lib/services/people";
import { calculateEstateReadiness } from "@/lib/services/readiness";
import {
  createVaultAsset,
  decryptAuthorizedAssetFile,
  uploadEncryptedAssetFile,
} from "@/lib/services/vault";
import {
  decryptAuthorizedEvidence,
  ownerCancelAccessRequest,
  releaseApprovedAccessRequest,
  revokeActiveAccessGrant,
  submitEmergencyAccessRequest,
  submitVerifierDecision,
  uploadVerificationEvidence,
} from "@/lib/services/verification";

let tempDir = "";

beforeAll(() => {
  vi.stubEnv("ENABLE_DEMO_MODE", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "digitalestate-test-"));
  process.env.DIGITALESTATE_DB_PATH = path.join(tempDir, "test.db");
  process.env.DIGITALESTATE_STORAGE_PATH = path.join(tempDir, "storage");
  vi.stubEnv("VAULT_REQUIRE_SEALED", undefined);
  vi.stubEnv("VAULT_GENERATION", undefined);
  vi.stubEnv("VAULT_SEALED_RING", undefined);
  vi.stubEnv("VAULT_MLKEM_PRIVATE_KEY", undefined);
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", undefined);
  vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "original");
  vi.stubEnv("VAULT_ENCRYPTION_KEY", randomBytes(32).toString("hex"));
  process.env.AUTH_SESSION_SECRET =
    "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
  resetLocalDbConnectionForTests();
});

afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  resetLocalDbConnectionForTests();
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe("End-to-End Conditional Access & Security Workflow", () => {
  it("enforces encryption, isolation, missed check-in safety, quorum voting, waiting period, cancellation, revocation, and append-only audit logs", async () => {
    const repo = getDbRepo();

    // 1. Register users
    const ownerReg = await registerUser({
      fullName: "Eleanor Owner",
      email: "owner@test.local",
      password: "Password1234",
      estateName: "Test Family Estate",
    });
    const ben1Reg = await registerUser({
      fullName: "Marcus Spouse",
      email: "spouse@test.local",
      password: "Password1234",
    });
    const ben2Reg = await registerUser({
      fullName: "Claire Sibling",
      email: "sibling@test.local",
      password: "Password1234",
    });
    const ver1Reg = await registerUser({
      fullName: "Arthur Counsel",
      email: "ver1@test.local",
      password: "Password1234",
    });
    const ver2Reg = await registerUser({
      fullName: "Priya Physician",
      email: "ver2@test.local",
      password: "Password1234",
    });

    const owner = ownerReg.profile;
    const ben1User = ben1Reg.profile;
    const ben2User = ben2Reg.profile;
    const ver1User = ver1Reg.profile;
    const ver2User = ver2Reg.profile;

    for (const user of [ben1User, ben2User, ver1User, ver2User]) {
      await repo.updateProfile(user.id, { email_verified: true });
      user.email_verified = true;
    }

    // Verify login works with real scrypt verification
    const loginAttempt = await loginWithPassword({
      email: "owner@test.local",
      password: "Password1234",
    });
    expect(loginAttempt.status).toBe("authenticated");

    const estate = (await getPrimaryEstateForOwner(owner.id))!;

    // 2. Create two distinct assets & upload encrypted PDF
    const insuranceAsset = await createVaultAsset(owner, {
      estateId: estate.id,
      name: "Life Insurance Policy",
      category: "insurance_policy",
      description: "Term policy details",
      institutionName: "Horizon Mutual",
      maskedReference: "POL-****-1111",
      estimatedValue: 500000,
      currency: "USD",
      accessConditions: "Verified emergency only",
      sensitivityLevel: "critical",
      isEssential: true,
    });
    const propertyAsset = await createVaultAsset(owner, {
      estateId: estate.id,
      name: "Oakridge Property Deed",
      category: "property_document",
      description: "Residential deed",
      institutionName: "County Registry",
      maskedReference: "DEED-****-2222",
      estimatedValue: 400000,
      currency: "USD",
      accessConditions: "Verified emergency only",
      sensitivityLevel: "high",
      isEssential: true,
    });

    const pdfBytes = Buffer.from("%PDF-1.4\nSecret Policy Content\n%%EOF", "utf8");
    const insFile = await uploadEncryptedAssetFile({
      user: owner,
      assetId: insuranceAsset.id,
      originalFilename: "horizon_policy.pdf",
      mimeType: "application/pdf",
      plaintextBuffer: pdfBytes,
    });

    // Verify encrypted payload on disk does NOT equal plaintext
    const encryptedDiskPath = path.join(
      process.env.DIGITALESTATE_STORAGE_PATH!,
      insFile.storage_bucket,
      ...insFile.storage_path.split("/")
    );
    const onDiskBytes = fs.readFileSync(encryptedDiskPath);
    expect(onDiskBytes.toString("utf8")).not.toContain("Secret Policy Content");

    // 3. Invite & accept beneficiaries and verifiers
    const ben1Inv = await inviteBeneficiary(owner, {
      estateId: estate.id,
      fullName: "Marcus Spouse",
      email: ben1User.email,
      relationship: "Spouse",
    });
    const ben2Inv = await inviteBeneficiary(owner, {
      estateId: estate.id,
      fullName: "Claire Sibling",
      email: ben2User.email,
      relationship: "Sibling",
    });
    const ver1Inv = await inviteTrustedVerifier(owner, {
      estateId: estate.id,
      fullName: "Arthur Counsel",
      email: ver1User.email,
      relationship: "Attorney",
    });
    const ver2Inv = await inviteTrustedVerifier(owner, {
      estateId: estate.id,
      fullName: "Priya Physician",
      email: ver2User.email,
      relationship: "Physician",
    });

    const tokenOf = (url: string) =>
      decodeURIComponent(url.split("token=")[1] ?? "");

    // Wrong user cannot accept ben1's invitation
    await expect(
      respondToInvitation({
        user: ben2User,
        rawToken: tokenOf(ben1Inv.invitationUrl),
        decision: "accept",
      })
    ).rejects.toThrow(/Forbidden/);

    await respondToInvitation({
      user: ben1User,
      rawToken: tokenOf(ben1Inv.invitationUrl),
      decision: "accept",
    });
    await respondToInvitation({
      user: ben2User,
      rawToken: tokenOf(ben2Inv.invitationUrl),
      decision: "accept",
    });
    await respondToInvitation({
      user: ver1User,
      rawToken: tokenOf(ver1Inv.invitationUrl),
      decision: "accept",
    });
    await respondToInvitation({
      user: ver2User,
      rawToken: tokenOf(ver2Inv.invitationUrl),
      decision: "accept",
    });

    // 4. Assign Insurance -> Spouse (ben1), Property -> Sibling (ben2)
    const insurancePermission = await assignAssetPermission(owner, {
      estateId: estate.id,
      assetId: insuranceAsset.id,
      beneficiaryId: ben1Inv.beneficiary.id,
      permissionLevel: "view_and_download",
    });
    await assignAssetPermission(owner, {
      estateId: estate.id,
      assetId: propertyAsset.id,
      beneficiaryId: ben2Inv.beneficiary.id,
      permissionLevel: "view",
    });

    expect(await repo.revokeAssetPermission(insurancePermission.id, "unrelated-estate")).toBe(false);

    // Sealed legacy message for Spouse
    await expect(createEncryptedLegacyMessage(owner, {
      estateId: estate.id, beneficiaryId: ben1Inv.beneficiary.id, title: "Recovery phrase",
      body: "Personal guidance.", releaseCondition: "upon_emergency_grant", status: "sealed",
    })).rejects.toThrow(/Do not store/);
    const used = async () => (await repo.getEstateById(estate.id))!.storage_used_bytes;
    const beforeAttachment = await used();
    const legacyMsg = await createEncryptedLegacyMessage(owner, {
      attachment: { filename: "instructions.pdf", mimeType: "application/pdf", buffer: pdfBytes },
      estateId: estate.id,
      beneficiaryId: ben1Inv.beneficiary.id,
      title: "For Marcus",
      body: "Private heartfelt guidance.",
      releaseCondition: "upon_emergency_grant",
      status: "sealed",
    });

    expect(await used()).toBe(beforeAttachment + pdfBytes.length);
    // Beneficiary cannot decrypt sealed legacy message prematurely
    await expect(decryptLegacyMessageForUser(ben1User, legacyMsg.id)).rejects.toThrow();

    // 5. Unauthorized asset request blocked
    await expect(
      submitEmergencyAccessRequest(ben2User, {
        estateId: estate.id,
        reason: "incapacitated",
        explanation: "Attempting to request unassigned insurance asset.",
        assetIds: [insuranceAsset.id],
      })
    ).rejects.toThrow(/not assigned to you/);

    // 6. Configure check-in with 2 approvals and 24h waiting period
    await updateCheckinConfiguration(owner, {
      estateId: estate.id,
      intervalPreset: "30",
      gracePeriodDays: 7,
      requiredVerifierApprovals: 2,
      waitingPeriodHours: 24,
    });

    // Simulate missed check-in and grace expiration -> NEVER auto-releases!
    await triggerVerificationWorkflowFromMissedCheckin({
      estateId: estate.id,
      actor: owner,
      stage: "missed",
    });
    const overdue = await repo.getCheckinSettingsByEstate(estate.id);
    const edited = await updateCheckinConfiguration(owner, {
      estateId: estate.id, intervalPreset: "15", gracePeriodDays: 8,
      requiredVerifierApprovals: 2, waitingPeriodHours: 24, status: "active",
    });
    expect(edited).toMatchObject({
      status: overdue!.status, next_checkin_due_at: overdue!.next_checkin_due_at,
      last_checkin_at: overdue!.last_checkin_at, grace_expires_at: overdue!.grace_expires_at,
      reminder_sent_count: overdue!.reminder_sent_count, last_reminder_at: overdue!.last_reminder_at,
      interval_days: 15, grace_period_days: 8,
    });
    await triggerVerificationWorkflowFromMissedCheckin({
      estateId: estate.id,
      actor: owner,
      stage: "grace_expired",
    });

    const estateAfterGrace = await repo.getEstateById(estate.id);
    expect(estateAfterGrace?.status).toBe("verification_required");

    const preReleaseCheck = await authorizeAssetFileAccess({
      fileId: insFile.id,
      user: ben1User,
      mode: "download",
    });
    expect(preReleaseCheck.allowed).toBe(false);

    // 7. Fraudulent request can be cancelled by owner
    const fraudulentReq = await submitEmergencyAccessRequest(ben1User, {
      estateId: estate.id,
      reason: "other",
      explanation: "Premature request while owner is responsive.",
      assetIds: [insuranceAsset.id],
    });
    await ownerCancelAccessRequest({
      owner,
      requestId: fraudulentReq.id,
      reason: "Owner alive and cancelled unauthorized request.",
    });
    await expect(
      submitVerifierDecision({
        verifierUser: ver1User,
        requestId: fraudulentReq.id,
        decision: "approve",
        comment: "Trying to vote on cancelled request",
      })
    ).rejects.toThrow(/cancelled/);

    const third = (await registerUser({ fullName: "Third Verifier", email: "third@test.local", password: "Password1234" })).profile;
    third.email_verified = true;
    await repo.updateProfile(third.id, { email_verified: true });
    const appointment = await repo.createVerifier({
      estate_id: estate.id, owner_id: owner.id, full_name: third.full_name,
      user_id: third.id, email: third.email, relationship: "friend", status: "accepted",
    });
    const request = () => submitEmergencyAccessRequest(ben1User, {
      estateId: estate.id, reason: "medical_emergency", explanation: "Hospital care needed.",
      assetIds: [insuranceAsset.id],
    });
    const vote = (requestId: string, verifierUser: typeof third, decision: "approve" | "reject") =>
      submitVerifierDecision({ requestId, verifierUser, decision, comment: "Independent review." });
    const rejected = await request();
    expect((await vote(rejected.id, ver1User, "reject")).request.status).toBe("under_review");
    expect((await vote(rejected.id, ver2User, "reject")).request.status).toBe("rejected");
    const stale = await request();
    await vote(stale.id, third, "approve");
    await repo.updateVerifier(appointment.id, { status: "revoked", revoked_at: new Date().toISOString() });
    expect((await vote(stale.id, ver1User, "approve")).approveCount).toBe(1);
    await ownerCancelAccessRequest({ owner, requestId: stale.id, reason: "Review cancelled" });
    await repo.updateVerifier(appointment.id, { status: "accepted", revoked_at: null });
    const restrictedMessage = await createEncryptedLegacyMessage(owner, {
      estateId: estate.id, beneficiaryId: ben1Inv.beneficiary.id, title: "Later",
      body: "Restricted private message", releaseCondition: "upon_incapacity_or_death", status: "sealed",
    });

    // 8. Legitimate emergency request + private evidence upload
    const validReq = await submitEmergencyAccessRequest(ben1User, {
      estateId: estate.id,
      reason: "medical_emergency",
      explanation: "Hospitalized and unable to manage family insurance claims.",
      assetIds: [insuranceAsset.id],
    });
    await expect(request()).rejects.toThrow(/already open/);
    const ev = await uploadVerificationEvidence({
      user: ben1User,
      requestId: validReq.id,
      documentType: "medical_record",
      description: "Attending hospital verification letter.",
      originalFilename: '\u092a\u094d\u0930\u092e\u093e\u0923 "final".pdf',
      mimeType: "application/pdf",
      plaintextBuffer: Buffer.from("%PDF-1.4\nMedical Record\n%%EOF", "utf8"),
    });

    // Migrate an existing estate without changing the original key or its ID.
    const { rotateKeys, verifyRecovery } = await import("@/scripts/rotate-keys");
    const { publicKey, privateKey } = generateKeyPairSync("ml-kem-768");
    const ring = { original: process.env.VAULT_ENCRYPTION_KEY, next: randomBytes(32).toString("hex") };
    vi.stubEnv("VAULT_SEALED_RING", sealVaultRing(JSON.stringify(ring), publicKey));
    vi.stubEnv("VAULT_MLKEM_PRIVATE_KEY", privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"));
    vi.stubEnv("VAULT_REQUIRE_SEALED", "true");
    vi.stubEnv("VAULT_ENCRYPTION_KEY", undefined);
    approveFixture(publicKey, JSON.stringify(ring), "original");
    expect(await rotateKeys()).toBe(0);

    // Capture the trusted inventory independently of the staging restore.
    const inventory = await verifyRecovery();
    expect(inventory.records).toBeGreaterThan(2);
    expect(inventory.signed).toBeGreaterThan(0);
    const sourceDb = process.env.DIGITALESTATE_DB_PATH!;
    const sourceStorage = process.env.DIGITALESTATE_STORAGE_PATH!;
    const snapshot = path.join(tempDir, "backup.db");
    const stage = path.join(tempDir, "restored.db");
    const stagedStorage = path.join(tempDir, "restored-storage");
    await backup(getLocalDb(), snapshot);
    fs.cpSync(sourceStorage, path.join(tempDir, "backup-storage"), { recursive: true });
    fs.copyFileSync(snapshot, stage);
    fs.cpSync(path.join(tempDir, "backup-storage"), stagedStorage, { recursive: true });
    resetLocalDbConnectionForTests();
    process.env.DIGITALESTATE_DB_PATH = stage;
    process.env.DIGITALESTATE_STORAGE_PATH = stagedStorage;
    try {
      expect(await verifyRecovery(inventory.digest)).toEqual(inventory);
      const restored = new DatabaseSync(stage);
      const file = restored.prepare("SELECT storage_bucket, storage_path FROM asset_files LIMIT 1").get() as Record<string, string>;
      restored.close();
      const blob = path.join(stagedStorage, file.storage_bucket, file.storage_path);
      const saved = fs.readFileSync(blob);
      fs.writeFileSync(blob, saved.subarray(1));
      await expect(verifyRecovery(inventory.digest)).rejects.toThrow();
      fs.writeFileSync(blob, saved);
      await expect(verifyRecovery("0".repeat(64))).rejects.toThrow(/inventory mismatch/);
      expect(await verifyRecovery(inventory.digest)).toEqual(inventory);
      vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "next");
      approveFixture(publicKey, JSON.stringify(ring), "next", 2);
      const stagingDb = getLocalDb();
      stagingDb.exec("CREATE TEMP TRIGGER interrupt_rotation BEFORE UPDATE ON verification_evidence BEGIN SELECT RAISE(ABORT, 'staging interruption'); END");
      await expect(rotateKeys()).rejects.toThrow(/staging interruption/);
      expect(stagingDb.prepare("SELECT id FROM asset_files WHERE encryption_key_id='next'").get()).toBeTruthy();
      expect((await verifyRecovery()).records).toBe(inventory.records);
      stagingDb.exec("DROP TRIGGER interrupt_rotation");
      expect(await rotateKeys()).toBeGreaterThan(0);
      expect((await verifyRecovery()).signed).toBe(inventory.signed);
      vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "original");
      approveFixture(publicKey, JSON.stringify(ring), "original", 3);
      expect(await rotateKeys()).toBeGreaterThan(0);
      expect(await rotateKeys()).toBe(0);
      expect((await verifyRecovery()).records).toBe(inventory.records);
      const corrupted = getLocalDb();
      corrupted.prepare("INSERT INTO audit_logs (id,actor_email,actor_role,action,resource_type,resource_id,status,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
        .run("unsigned-fixture", "test", "system", "test", "asset", "fixture", "success", "{}", new Date().toISOString());
      await expect(verifyRecovery()).rejects.toThrow(/audit verification/);
    } finally {
      resetLocalDbConnectionForTests();
      process.env.DIGITALESTATE_DB_PATH = sourceDb;
      process.env.DIGITALESTATE_STORAGE_PATH = sourceStorage;
    }
    expect(await verifyRecovery(inventory.digest)).toEqual(inventory);
    vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "next");
    await expect(rotateKeys()).rejects.toThrow(/authenticate/);
    approveFixture(publicKey, JSON.stringify(ring), "next", 4);
    const db = getLocalDb();
    const profile = db.prepare("SELECT id FROM profiles WHERE mfa_pending_secret_encrypted IS NULL LIMIT 1").get() as { id: string };
    const setPending = db.prepare("UPDATE profiles SET mfa_pending_secret_encrypted=? WHERE id=?");
    setPending.run("invalid-fixture", profile.id);
    const changes = () => db.prepare("SELECT total_changes() AS count").get();
    const before = changes();
    await expect(rotateKeys()).rejects.toThrow(/authentication factor/);
    expect(changes()).toEqual(before);
    setPending.run(null, profile.id);
    expect(await rotateKeys()).toBeGreaterThan(0);
    expect(await rotateKeys()).toBe(0);

    // Unrelated beneficiary cannot inspect evidence; trusted verifier CAN
    await expect(
      decryptAuthorizedEvidence({ evidenceId: ev.id, user: ben2User })
    ).rejects.toThrow(/Unauthorized/);
    const verEv = await decryptAuthorizedEvidence({
      evidenceId: ev.id,
      user: ver1User,
    });
    expect(verEv.plaintext.toString("utf8")).toContain("Medical Record");

    const { GET: downloadEvidence } = await import("@/app/api/evidence/[evidenceId]/route");
    const evidenceSession = vi.spyOn(await import("@/lib/services/auth"), "getCurrentSession")
      .mockResolvedValue({ user: ver1User, sessionId: "test" });
    try {
      const { NextRequest: EvidenceRequest } = await import("next/server");
      const downloaded = await downloadEvidence(new EvidenceRequest("https://estate.test/api/evidence/" + ev.id), {
        params: Promise.resolve({ evidenceId: ev.id }),
      });
      expect(downloaded.status).toBe(200);
      expect(downloaded.headers.get("content-disposition")).toContain("filename*=UTF-8''");
    } finally {
      evidenceSession.mockRestore();
    }

    // 9. Multi-person verification: Verifier 1 approves -> duplicate blocked -> still locked
    await submitVerifierDecision({
      verifierUser: ver1User,
      requestId: validReq.id,
      decision: "approve",
      comment: "Confirmed with hospital.",
    });
    await expect(
      submitVerifierDecision({
        verifierUser: ver1User,
        requestId: validReq.id,
        decision: "approve",
        comment: "Duplicate vote attempt.",
      })
    ).rejects.toThrow(/Duplicate/);

    const afterOneVote = await authorizeAssetFileAccess({
      fileId: insFile.id,
      user: ben1User,
      mode: "download",
    });
    expect(afterOneVote.allowed).toBe(false);

    // 10. Verifier 2 approves -> approved with 24h waiting period -> premature release blocked
    const vote2 = await submitVerifierDecision({
      verifierUser: ver2User,
      requestId: validReq.id,
      decision: "approve",
      comment: "Medical status independently confirmed.",
    });
    expect(vote2.request.status).toBe("approved");
    await expect(vote(validReq.id, third, "approve")).rejects.toThrow(/approved/);
    expect((await repo.getAccessRequestById(validReq.id))?.waiting_period_ends_at).toBe(vote2.request.waiting_period_ends_at);

    await expect(
      releaseApprovedAccessRequest({
        actor: ben1User,
        requestId: validReq.id,
      })
    ).rejects.toThrow(/Waiting period/);

    const unauthorized = { actor: ben2User, requestId: validReq.id, forceExpireWaitingPeriodForDemo: true };
    await expect(releaseApprovedAccessRequest(unauthorized)).rejects.toThrow(/Forbidden/);
    await repo.updateAccessRequest(validReq.id, { waiting_period_ends_at: new Date(Date.now() - 1000).toISOString() });

    // 11. Complete waiting period -> Beneficiary 1 downloads Insurance PDF; Beneficiary 2 STILL blocked!
    await releaseApprovedAccessRequest({
      actor: owner,
      requestId: validReq.id,
    });

    const auditFailure = vi.spyOn(repo, "appendAuditLog").mockRejectedValueOnce(new Error("private database details"));
    await expect(decryptAuthorizedAssetFile({
      fileId: insFile.id, user: ben1User, mode: "download",
    })).rejects.toThrow(/audit unavailable/i);
    auditFailure.mockRestore();

    const decryptedBySpouse = await decryptAuthorizedAssetFile({
      fileId: insFile.id,
      user: ben1User,
      mode: "download",
    });
    expect(decryptedBySpouse.plaintext.equals(pdfBytes)).toBe(true);

    await expect(
      decryptAuthorizedAssetFile({
        fileId: insFile.id,
        user: ben2User,
        mode: "download",
      })
    ).rejects.toThrow(/Unauthorized/);

    // Sealed legacy message is now released to Spouse
    const { GET: listEstates } = await import("@/app/api/beneficiary/estates/route");
    const sessionService = await import("@/lib/services/auth");
    const auth = vi.spyOn(sessionService, "getCurrentSession").mockResolvedValue({ user: ben1User, sessionId: "test" });
    try {
      const overview = await (await listEstates()).json();
      const summary = overview.estates.find((item: { estateId: string }) => item.estateId === estate.id);
      expect(summary.releasedMessages[0].id).toBe(legacyMsg.id);
      expect(summary.releasedMessages[0]).not.toHaveProperty("body");
      expect(summary.assignedAssets[0].files.length).toBeGreaterThan(0);
    } finally { auth.mockRestore(); }
    const releasedMsg = await decryptLegacyMessageForUser(ben1User, legacyMsg.id);
    expect(releasedMsg.plaintextBody).toBe("Private heartfelt guidance.");

    expect((await repo.getLegacyMessageById(restrictedMessage.id))?.status).toBe("sealed");

    // 12. Revocation immediately stops future downloads
    const grants = await repo.listAccessGrantsByEstate(estate.id);
    expect(grants.length).toBe(1);
    const otherEstate = await repo.createEstate({ owner_id: owner.id, name: "Earlier estate" });
    getLocalDb().prepare("UPDATE estates SET created_at=? WHERE id=?").run("2000-01-01T00:00:00.000Z", otherEstate.id);
    await revokeActiveAccessGrant(owner, grants[0].id);

    await expect(
      decryptAuthorizedAssetFile({
        fileId: insFile.id,
        user: ben1User,
        mode: "download",
      })
    ).rejects.toThrow(/Locked/);

    // 13. Emergency Card public view & revocation
    const cardRes = await upsertOwnerEmergencyCard(owner, {
      estateId: estate.id,
      preferredName: "Eleanor",
      emergencyContacts: [{ name: "Marcus", phone: "+1-555-0100" }],
      showBloodGroup: true, showAllergies: false, showEmergencyContacts: false,
      bloodGroup: "O+",
      allergies: "None",
      generalInstructions: "Call Marcus",
      isActive: true,
    });
    const publicCard = await getSanitizedPublicEmergencyCard(cardRes.card.public_token);
    expect(publicCard?.active).toBe(true);
    expect(publicCard).toEqual({ active: true, bloodGroup: "O+" });
    expect(Object.keys(publicCard || {})).not.toContain("assets");
    const views = (await repo.listAuditLogs({ estateId: estate.id }))
      .filter(entry => entry.action === "emergency_card.public_access");
    expect(views).toMatchObject([{
      actor_id: null, actor_email: "anonymous", ip_address: null,
      resource_id: cardRes.card.id, metadata_json: { fieldsShown: ["blood_group"], active: true },
    }]);

    await upsertOwnerEmergencyCard(owner, {
      estateId: estate.id,
      preferredName: "Eleanor",
      emergencyContacts: [{ name: "Marcus", phone: "+1-555-0100" }],
      showBloodGroup: true, showAllergies: false, showEmergencyContacts: false,
      bloodGroup: "O+",
      allergies: "None",
      generalInstructions: "Call Marcus",
      isActive: false,
    });
    const { GET: getPublicCard } = await import("@/app/api/emergency-card/[token]/route");
    const { NextRequest } = await import("next/server");
    const requestCard = (token: string) => getPublicCard(
      new NextRequest("https://estate.test/api/emergency-card/" + token),
      { params: Promise.resolve({ token }) },
    );
    const [revoked, unknown] = await Promise.all([
      requestCard(cardRes.card.public_token), requestCard("unknown"),
    ]);
    expect(revoked.status).toBe(404);
    expect(revoked.status).toBe(unknown.status);
    expect(await revoked.json()).toEqual(await unknown.json());
    for (let i = 0; i < 28; i++) expect((await requestCard("unknown")).status).toBe(404);
    expect((await requestCard("unknown")).status).toBe(429);

    const race = await request();
    await vote(race.id, ver1User, "approve");
    await vote(race.id, ver2User, "approve");
    await repo.updateAccessRequest(race.id, { waiting_period_ends_at: new Date(0).toISOString() });
    const results = await Promise.allSettled([
      ownerCancelAccessRequest({ owner, requestId: race.id, reason: "Owner cancelled" }),
      releaseApprovedAccessRequest({ actor: owner, requestId: race.id }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const final = await repo.getAccessRequestById(race.id);
    const active = (await repo.listAccessGrantsByEstate(estate.id)).filter((g) =>
      g.access_request_id === race.id && g.status === "active");
    expect(["cancelled", "access_granted"]).toContain(final?.status);
    expect(active.length).toBe(final?.status === "cancelled" ? 0 : 1);

    // 14. Readiness score & append-only audit log enforcement
    const readiness = calculateEstateReadiness({
      owner,
      assets: [insuranceAsset, propertyAsset],
      beneficiaries: [ben1Inv.beneficiary, ben2Inv.beneficiary],
      permissions: await repo.listAssetPermissionsByEstate(estate.id),
      verifiers: [ver1Inv.verifier, ver2Inv.verifier],
      checkinSettings: await repo.getCheckinSettingsByEstate(estate.id),
      emergencyCard: cardRes.card,
    });
    expect(readiness.score).toBeGreaterThan(50);

    const logs = await repo.listAuditLogs({ estateId: estate.id });
    expect(logs.length).toBeGreaterThan(5);
    expect(logs.every(entry => auditIntegrity(entry) === "verified")).toBe(true);
    expect(auditIntegrity({ ...logs[0], action: "changed" })).toBe("invalid");
    expect(auditIntegrity({ ...logs[0], metadata_json: {} })).toBe("unsigned");
    expect(() =>
      getLocalDb().prepare("DELETE FROM audit_logs").run()
    ).toThrow(/append-only/);
  });

  it("seeds and cleanly resets isolated demo data without violating append-only audit logs", async () => {
    const { ensureDemoEnvironmentSeeded, resetAndSeedDemoEnvironment } =
      await import("@/lib/services/demo");
    const first = await ensureDemoEnvironmentSeeded();
    expect(first.estateId).toBeTruthy();
    const second = await resetAndSeedDemoEnvironment();
    expect(second.estateId).toBeTruthy();
    expect(second.estateId).not.toBe(first.estateId);
  });

  it("rotates stored records and reads a migrated vault file with only the new key", async () => {
    const { rotateKeys } = await import("@/scripts/rotate-keys");
    const { decryptBuffer } = await import("@/lib/security/crypto");
    const { getEncryptedBlob } = await import("@/lib/storage/private-storage");
    const prior = Object.fromEntries(readVaultKeys());
    vi.restoreAllMocks();
    vi.stubEnv("VAULT_GENERATION", undefined);
    vi.stubEnv("VAULT_REQUIRE_SEALED", undefined);
    vi.stubEnv("VAULT_MLKEM_PRIVATE_KEY", undefined);
    vi.stubEnv("VAULT_SEALED_RING", undefined);
    vi.stubEnv("VAULT_ENCRYPTION_KEY", undefined);
    const active = randomBytes(32).toString("hex");
    vi.stubEnv("VAULT_ENCRYPTION_KEYS", JSON.stringify({ ...prior, active }));
    vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "active");
    expect(await rotateKeys()).toBeGreaterThan(0);
    vi.stubEnv("VAULT_ENCRYPTION_KEYS", JSON.stringify({ active }));
    const file = getLocalDb().prepare("SELECT * FROM asset_files LIMIT 1").get() as Record<string, string>;
    const bytes = await getEncryptedBlob(file.storage_bucket, file.storage_path);
    const plain = decryptBuffer(bytes, file.encryption_iv, file.encryption_auth_tag,
      `vault:${file.estate_id}:${file.asset_id}`, file.encryption_key_id, file.id);
    expect(plain.subarray(0, 5).toString()).toBe("%PDF-");
    await expect(rotateKeys()).rejects.toThrow(/audit verification/);
    vi.stubEnv("VAULT_ENCRYPTION_KEYS", JSON.stringify({ ...prior, active }));
    expect(await rotateKeys()).toBe(0);
  });
});
