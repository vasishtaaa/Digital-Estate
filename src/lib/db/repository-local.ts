import type { AuditPosition } from "../api/audit-page";
import { summaryOrder, type SummaryRows, type SummaryRow } from "./beneficiary-summary";
import { Conflict, Forbidden, NotFound } from "@/lib/errors";
import { encryptMetadata } from "../security/asset-metadata";
import crypto from "node:crypto";
import { getLocalDb, runInTransaction } from "./local-db";
import {
  mapAccessGrant,
  mapAccessRequest,
  mapAsset,
  mapAssetFile,
  mapAssetPermission,
  mapAuditLog,
  mapBeneficiary,
  mapCheckinHistory,
  mapCheckinSettings,
  mapEmergencyCard,
  mapEstateFeatureRecord,
  mapEstate,
  mapInvitation,
  mapLegacyMessage,
  mapMisuseReport,
  mapNotification,
  mapProfile,
  mapVerificationEvidence,
  mapVerificationVote,
  mapVerifier,
} from "./mappers";
import type {
  AccessGrant,
  AccessRequest,
  Asset,
  AssetFile,
  AssetPermission,
  AuditLogEntry,
  Beneficiary,
  CheckinHistoryItem,
  CheckinConfiguration,
  CheckinSettings,
  EmergencyCard,
  EstateFeatureRecord,
  EstateFeatureRecordType,
  Estate,
  Invitation,
  LegacyMessage,
  MisuseReport,
  NotificationItem,
  Profile,
  TrustedVerifier,
  VerificationDecision,
  VerificationEvidence,
  VerificationVote,
} from "@/types/database";

type Row = Record<string, unknown>;
type SqlParam = string | number | null;
const nowIso = () => new Date().toISOString();

function queryAll(sql: string, params: SqlParam[] = []): Row[] {
  return getLocalDb().prepare(sql).all(...params) as Row[];
}

function queryOne(sql: string, params: SqlParam[] = []): Row | null {
  const row = getLocalDb().prepare(sql).get(...params) as Row | undefined;
  return row ?? null;
}

const writableColumns = {
  profiles: ["full_name", "preferred_name", "phone", "account_status", "email_verified", "failed_login_attempts", "locked_until"],
  estates: ["name", "description", "status", "storage_used_bytes"],
  beneficiaries: ["user_id", "status", "accepted_at", "revoked_at"],
  trusted_verifiers: ["user_id", "status", "accepted_at", "revoked_at"],
  access_requests: ["status", "approved_at", "waiting_period_ends_at", "access_granted_at", "cancelled_by_owner_at", "cancellation_reason"],
  access_grants: ["status", "revoked_at", "revoked_by"],
  misuse_reports: ["status", "admin_notes", "resolved_by"],
} as const;

function updateWhere(
  table: keyof typeof writableColumns,
  id: string,
  patch: Record<string, SqlParam | boolean | undefined>,
  expectedStatus?: string
) {
  const assignments = ["updated_at = ?"];
  const values: SqlParam[] = [nowIso()];
  for (const column of writableColumns[table]) {
    const value = patch[column];
    if (value === undefined) continue;
    assignments.push(column + " = ?");
    values.push(typeof value === "boolean" ? Number(value) : value);
  }
  values.push(id);
  if (expectedStatus !== undefined) values.push(expectedStatus);
  const guard = expectedStatus === undefined ? "" : " AND status = ?";
  return queryOne(
    "UPDATE " + table + " SET " + assignments.join(", ") + " WHERE id = ?" + guard + " RETURNING *",
    values
  );
}

export interface LocalAuthCredentials {
  user_id: string;
  password_hash: string;
  password_salt: string;
  email_verification_token_hash: string | null;
  reset_token_hash: string | null;
  reset_token_expires_at: string | null;
}

export interface LocalSessionRecord {
  id: string;
  user_id: string;
  token_hash: string;
  user_agent: string;
  ip_address: string;
  mfa_verified: boolean;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}

export const localRepo = {
  // ---- Profiles & Local Auth ----
  async stageMfa(id: string, secret: string) {
    return !!getLocalDb().prepare("UPDATE profiles SET mfa_pending_secret_encrypted=? WHERE id=? AND mfa_enabled=0")
      .run(secret, id).changes;
  },
  async consumeMfaStep(id: string, secret: string, step: number, action: "enable" | "login" | "disable") {
    const enabling = action === "enable";
    const column = enabling ? "mfa_pending_secret_encrypted" : "mfa_secret_encrypted";
    return !!getLocalDb().prepare(`UPDATE profiles SET mfa_last_used_step=?, mfa_enabled=?,
      mfa_secret_encrypted=?, mfa_pending_secret_encrypted=NULL, failed_login_attempts=0, locked_until=NULL
      WHERE id=? AND mfa_enabled=? AND ${column}=? AND (mfa_last_used_step IS NULL OR mfa_last_used_step < ?)`)
      .run(step, action === "disable" ? 0 : 1, action === "disable" ? null : secret,
        id, enabling ? 0 : 1, secret, step).changes;
  },
  async revokeOtherSessions(id: string, current: string) {
    getLocalDb().prepare("UPDATE local_sessions SET revoked_at=? WHERE user_id=? AND id<>? AND revoked_at IS NULL")
      .run(nowIso(), id, current);
  },
  async getProfileById(id: string): Promise<Profile | null> {
    const r = queryOne("SELECT * FROM profiles WHERE id = ?", [id]);
    return r ? mapProfile(r) : null;
  },
  async getProfileByEmail(email: string): Promise<Profile | null> {
    const r = queryOne("SELECT * FROM profiles WHERE LOWER(email) = LOWER(?)", [email]);
    return r ? mapProfile(r) : null;
  },
  async listProfiles(): Promise<Profile[]> {
    return queryAll("SELECT * FROM profiles ORDER BY created_at DESC").map(mapProfile);
  },
  async createProfile(input: {
    id: string;
    email: string;
    full_name: string;
    preferred_name?: string | null;
    phone?: string | null;
    platform_role?: "user" | "admin";
    email_verified?: boolean;
    is_demo_account?: boolean;
  }): Promise<Profile> {
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO profiles (
          id, email, full_name, preferred_name, phone, platform_role, account_status,
          email_verified, mfa_enabled, is_demo_account, failed_login_attempts, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, 0, ?, 0, ?, ?)`
      )
      .run(
        input.id,
        input.email.toLowerCase(),
        input.full_name,
        input.preferred_name ?? null,
        input.phone ?? null,
        input.platform_role ?? "user",
        input.email_verified ? 1 : 0,
        input.is_demo_account ? 1 : 0,
        now,
        now
      );
    return (await this.getProfileById(input.id))!;
  },
  async updateProfile(
    id: string,
    patch: Partial<{
      full_name: string;
      preferred_name: string | null;
      phone: string | null;
      account_status: "active" | "suspended" | "locked";
      email_verified: boolean;
      failed_login_attempts: number;
      locked_until: string | null;
    }>
  ): Promise<Profile | null> {
    const row = updateWhere("profiles", id, patch);
    return row ? mapProfile(row) : null;
  },

  async createLocalCredentials(input: {
    userId: string;
    passwordHash: string;
    passwordSalt: string;
    emailVerificationTokenHash: string | null;
  }): Promise<void> {
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO local_auth_credentials (
          user_id, password_hash, password_salt, email_verification_token_hash, email_verification_expires_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.userId,
        input.passwordHash,
        input.passwordSalt,
        input.emailVerificationTokenHash,
        input.emailVerificationTokenHash ? new Date(Date.now() + 86400000).toISOString() : null,
        now,
        now
      );
  },
  async getLocalCredentials(userId: string): Promise<LocalAuthCredentials | null> {
    const r = queryOne("SELECT * FROM local_auth_credentials WHERE user_id = ?", [userId]);
    if (!r) return null;
    return {
      user_id: String(r.user_id),
      password_hash: String(r.password_hash),
      password_salt: String(r.password_salt),
      email_verification_token_hash:
        r.email_verification_token_hash == null
          ? null
          : String(r.email_verification_token_hash),
      reset_token_hash: r.reset_token_hash == null ? null : String(r.reset_token_hash),
      reset_token_expires_at:
        r.reset_token_expires_at == null ? null : String(r.reset_token_expires_at),
    };
  },
  consumeVerificationToken(hash: string): boolean {
    return runInTransaction(db => {
      const now = nowIso();
      const row = db.prepare(`UPDATE local_auth_credentials SET email_verification_token_hash=NULL,
        email_verification_expires_at=NULL, updated_at=? WHERE email_verification_token_hash=?
        AND email_verification_expires_at>? RETURNING user_id`).get(now, hash, now);
      if (!row) return false;
      db.prepare("UPDATE profiles SET email_verified=1,updated_at=? WHERE id=?").run(now, row.user_id);
      return true;
    });
  },
  async findCredentialsByResetTokenHash(hash: string): Promise<LocalAuthCredentials | null> {
    const r = queryOne("SELECT * FROM local_auth_credentials WHERE reset_token_hash = ?", [
      hash,
    ]);
    if (!r) return null;
    return this.getLocalCredentials(String(r.user_id));
  },
  upgradePasswordHash(userId: string, previous: string, next: { hash: string; salt: string }) {
    return getLocalDb().prepare("UPDATE local_auth_credentials SET password_hash=?, password_salt=?, updated_at=? WHERE user_id=? AND password_hash=?")
      .run(next.hash, next.salt, nowIso(), userId, previous).changes === 1;
  },
  async updateLocalCredentials(
    userId: string,
    patch: Partial<{
      password_hash: string;
      password_salt: string;
      reset_token_hash: string | null;
      reset_token_expires_at: string | null;
    }>
  ): Promise<void> {
    const assignments = ["updated_at=?"];
    const values: SqlParam[] = [nowIso()];
    for (const key of ["password_hash", "password_salt", "reset_token_hash", "reset_token_expires_at"] as const) {
      if (patch[key] === undefined) continue;
      assignments.push(key + "=?");
      values.push(patch[key]);
    }
    getLocalDb().prepare("UPDATE local_auth_credentials SET " + assignments.join(",") + " WHERE user_id=?").run(...values,userId);
  },

  async createLocalSession(input: {
    id: string;
    userId: string;
    tokenHash: string;
    userAgent: string;
    ipAddress: string;
    mfaVerified: boolean;
    expiresAt: string;
  }): Promise<void> {
    getLocalDb()
      .prepare(
        `INSERT INTO local_sessions (
          id, user_id, token_hash, user_agent, ip_address, mfa_verified, expires_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.id,
        input.userId,
        input.tokenHash,
        input.userAgent.slice(0, 200),
        input.ipAddress.slice(0, 80),
        input.mfaVerified ? 1 : 0,
        input.expiresAt,
        nowIso()
      );
  },
  touchActiveSession(id: string) {
    const now = Date.now();
    return getLocalDb().prepare(`UPDATE local_sessions SET last_seen_at=?
      WHERE id=? AND revoked_at IS NULL AND expires_at>? AND COALESCE(last_seen_at, created_at)>?`)
      .run(new Date(now).toISOString(), id, new Date(now).toISOString(), new Date(now - 86400000).toISOString()).changes === 1;
  },
  setSessionMfa(id: string, verified: boolean) {
    getLocalDb().prepare("UPDATE local_sessions SET mfa_verified=? WHERE id=? AND revoked_at IS NULL").run(verified ? 1 : 0, id);
  },
  async getLocalSessionById(id: string): Promise<LocalSessionRecord | null> {
    const r = queryOne("SELECT * FROM local_sessions WHERE id = ?", [id]);
    if (!r) return null;
    return {
      id: String(r.id),
      user_id: String(r.user_id),
      token_hash: String(r.token_hash),
      user_agent: String(r.user_agent),
      ip_address: String(r.ip_address),
      mfa_verified: r.mfa_verified === 1,
      expires_at: String(r.expires_at),
      revoked_at: r.revoked_at == null ? null : String(r.revoked_at),
      created_at: String(r.created_at),
    };
  },
  async listLocalSessionsByUser(userId: string): Promise<LocalSessionRecord[]> {
    return queryAll(
      "SELECT * FROM local_sessions WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC",
      [userId]
    ).map((r) => ({
      id: String(r.id),
      user_id: String(r.user_id),
      token_hash: String(r.token_hash),
      user_agent: String(r.user_agent),
      ip_address: String(r.ip_address),
      mfa_verified: r.mfa_verified === 1,
      expires_at: String(r.expires_at),
      revoked_at: r.revoked_at == null ? null : String(r.revoked_at),
      created_at: String(r.created_at),
    }));
  },
  async revokeLocalSession(sessionId: string): Promise<void> {
    getLocalDb()
      .prepare("UPDATE local_sessions SET revoked_at = ? WHERE id = ?")
      .run(nowIso(), sessionId);
  },
  async revokeAllLocalSessionsForUser(userId: string): Promise<void> {
    getLocalDb()
      .prepare(
        "UPDATE local_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL"
      )
      .run(nowIso(), userId);
  },

  // ---- Estates ----
  async getPrimaryEstateByOwner(ownerId: string): Promise<Estate | null> {
    const row = queryOne("SELECT * FROM estates WHERE owner_id=? AND is_primary=1", [ownerId]);
    return row ? mapEstate(row) : null;
  },
  async listEstatesByOwner(ownerId: string): Promise<Estate[]> {
    return queryAll("SELECT * FROM estates WHERE owner_id = ? ORDER BY created_at ASC", [
      ownerId,
    ]).map(mapEstate);
  },
  async listAllEstates(): Promise<Estate[]> {
    return queryAll("SELECT * FROM estates ORDER BY created_at DESC").map(mapEstate);
  },
  async getEstateById(id: string): Promise<Estate | null> {
    const r = queryOne("SELECT * FROM estates WHERE id = ?", [id]);
    return r ? mapEstate(r) : null;
  },
  async createEstate(input: {
    id?: string;
    owner_id: string;
    name: string;
    description?: string;
    is_primary?: boolean;
    is_demo?: boolean;
  }): Promise<Estate> {
    const id = input.id ?? crypto.randomUUID();
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO estates (
          id, owner_id, name, description, status, storage_quota_bytes, storage_used_bytes, is_primary, is_demo, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'active', 104857600, 0, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.owner_id,
        input.name,
        input.description ?? "",
        input.is_primary ? 1 : 0,
        input.is_demo ? 1 : 0,
        now,
        now
      );
    return (await this.getEstateById(id))!;
  },
  async reserveStorage(id: string, bytes: number) {
    if (!Number.isSafeInteger(bytes) || bytes <= 0) throw new Error("Invalid reservation.");
    return getLocalDb().prepare("UPDATE estates SET storage_used_bytes=storage_used_bytes+? WHERE id=? AND storage_used_bytes+?<=storage_quota_bytes")
      .run(bytes, id, bytes).changes === 1;
  },
  async releaseStorage(id: string, bytes: number) {
    if (!Number.isSafeInteger(bytes) || bytes <= 0) throw new Error("Invalid reservation.");
    getLocalDb().prepare("UPDATE estates SET storage_used_bytes=max(0,storage_used_bytes-?) WHERE id=?").run(bytes, id);
  },
  async updateEstate(
    id: string,
    patch: Partial<{
      name: string;
      description: string;
      status: Estate["status"];
      storage_used_bytes: number;
    }>
  ): Promise<Estate | null> {
    const row = updateWhere("estates", id, patch);
    return row ? mapEstate(row) : null;
  },

  // ---- Assets & Asset Files ----
  async listAssetsByEstate(estateId: string): Promise<Asset[]> {
    return queryAll("SELECT * FROM assets WHERE estate_id = ? ORDER BY created_at DESC", [
      estateId,
    ]).map(mapAsset);
  },
  async getAssetById(id: string): Promise<Asset | null> {
    const r = queryOne("SELECT * FROM assets WHERE id = ?", [id]);
    return r ? mapAsset(r) : null;
  },
  async createAsset(
    input: Omit<Asset, "id" | "created_at" | "updated_at"> & { id?: string }
  ): Promise<Asset> {
    const id = input.id ?? crypto.randomUUID();
    input = { ...input, ...encryptMetadata(input.estate_id, id, input) };
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO assets (
          id, estate_id, owner_id, name, category, description, institution_name,
          metadata_encrypted, masked_reference, estimated_value, currency, access_conditions,
          sensitivity_level, is_essential, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.estate_id,
        input.owner_id,
        input.name,
        input.category,
        input.description,
        input.institution_name,
        input.masked_reference,
        input.estimated_value,
        input.currency,
        input.access_conditions,
        input.sensitivity_level,
        input.is_essential ? 1 : 0,
        now,
        now
      );
    return (await this.getAssetById(id))!;
  },
  async updateAsset(
    id: string,
    patch: Partial<Omit<Asset, "id" | "estate_id" | "owner_id" | "created_at" | "updated_at">>
  ): Promise<Asset | null> {
    const row = queryOne("SELECT * FROM assets WHERE id=?", [id]);
    if (!row) return null;
    const metadata = row.metadata_encrypted ? patch : { ...mapAsset(row), ...patch };
    patch = { ...patch, ...encryptMetadata(String(row.estate_id), id, metadata) };
    const columns = ["name", "category", "description", "institution_name", "masked_reference",
      "estimated_value", "currency", "access_conditions", "sensitivity_level", "is_essential"] as const;
    const assignments = ["updated_at = ?", "metadata_encrypted = 1"];
    const values: SqlParam[] = [nowIso()];
    for (const key of columns) {
      const value = patch[key];
      if (value === undefined) continue;
      assignments.push(key + " = ?");
      values.push(typeof value === "boolean" ? Number(value) : value);
    }
    getLocalDb().prepare("UPDATE assets SET " + assignments.join(", ") + " WHERE id = ?").run(...values, id);
    return this.getAssetById(id);
  },

  async deleteAsset(id: string): Promise<void> {
    getLocalDb().prepare("DELETE FROM assets WHERE id = ?").run(id);
  },

  async listAssetFilesByAsset(assetId: string): Promise<AssetFile[]> {
    return queryAll(
      "SELECT * FROM asset_files WHERE asset_id = ? ORDER BY created_at DESC",
      [assetId]
    ).map(mapAssetFile);
  },
  async listAssetFilesByEstate(estateId: string): Promise<AssetFile[]> {
    return queryAll(
      "SELECT * FROM asset_files WHERE estate_id = ? ORDER BY created_at DESC",
      [estateId]
    ).map(mapAssetFile);
  },
  async getAssetFileById(id: string): Promise<AssetFile | null> {
    const r = queryOne("SELECT * FROM asset_files WHERE id = ?", [id]);
    return r ? mapAssetFile(r) : null;
  },
  async createAssetFile(
    input: Omit<AssetFile, "id" | "created_at" | "updated_at"> & { id?: string }
  ): Promise<AssetFile> {
    const id = input.id ?? crypto.randomUUID();
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO asset_files (
          id, asset_id, estate_id, uploaded_by, original_filename, sanitized_filename,
          mime_type, file_extension, file_size_bytes, sha256_checksum, storage_bucket,
          storage_path, encryption_alg, encryption_iv, encryption_auth_tag,
          encryption_key_id, preview_safe, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.asset_id,
        input.estate_id,
        input.uploaded_by,
        input.original_filename,
        input.sanitized_filename,
        input.mime_type,
        input.file_extension,
        input.file_size_bytes,
        input.sha256_checksum,
        input.storage_bucket,
        input.storage_path,
        input.encryption_alg,
        input.encryption_iv,
        input.encryption_auth_tag,
        input.encryption_key_id,
        input.preview_safe ? 1 : 0,
        now,
        now
      );
    return (await this.getAssetFileById(id))!;
  },
  async deleteAssetFile(id: string): Promise<void> {
    getLocalDb().prepare("DELETE FROM asset_files WHERE id = ?").run(id);
  },

  // ---- Beneficiaries, Verifiers, Invitations, Asset Permissions ----
  async listBeneficiariesByEstate(estateId: string): Promise<Beneficiary[]> {
    return queryAll(
      "SELECT * FROM beneficiaries WHERE estate_id = ? ORDER BY created_at ASC",
      [estateId]
    ).map(mapBeneficiary);
  },
  async beneficiarySummary<K extends keyof SummaryRows>(view: K, userId: string): Promise<SummaryRow<K>[]> {
    return queryAll("SELECT * FROM " + view + " WHERE user_id=? ORDER BY beneficiary_id," + summaryOrder[view], [userId]) as unknown as SummaryRow<K>[];
  },
  async listBeneficiariesByUser(userId: string): Promise<Beneficiary[]> {
    return queryAll(
      "SELECT * FROM beneficiaries WHERE user_id = ? ORDER BY created_at DESC",
      [userId]
    ).map(mapBeneficiary);
  },
  async getBeneficiaryById(id: string): Promise<Beneficiary | null> {
    const r = queryOne("SELECT * FROM beneficiaries WHERE id = ?", [id]);
    return r ? mapBeneficiary(r) : null;
  },
  async createBeneficiary(
    input: Omit<
      Beneficiary,
      "id" | "invited_at" | "accepted_at" | "revoked_at" | "created_at" | "updated_at"
    > & { id?: string; accepted_at?: string | null }
  ): Promise<Beneficiary> {
    const id = input.id ?? crypto.randomUUID();
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO beneficiaries (
          id, estate_id, owner_id, user_id, full_name, email, relationship, status,
          invited_at, accepted_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.estate_id,
        input.owner_id,
        input.user_id,
        input.full_name,
        input.email.toLowerCase(),
        input.relationship,
        input.status,
        now,
        input.accepted_at ?? null,
        now,
        now
      );
    return (await this.getBeneficiaryById(id))!;
  },
  async updateBeneficiaryIfStatus(id: string, expectedStatus: Beneficiary["status"], patch: Partial<{
      user_id: string | null;
      status: Beneficiary["status"];
      accepted_at: string | null;
      revoked_at: string | null;
    }>) {
    return this.updateBeneficiary(id, patch, expectedStatus);
  },
  async updateBeneficiary(
    id: string,
    patch: Partial<{
      user_id: string | null;
      status: Beneficiary["status"];
      accepted_at: string | null;
      revoked_at: string | null;
    }>,
    expectedStatus?: Beneficiary["status"]
  ): Promise<Beneficiary | null> {
    const row = updateWhere("beneficiaries", id, patch, expectedStatus);
    return row ? mapBeneficiary(row) : null;
  },

  async listVerifiersByEstate(estateId: string): Promise<TrustedVerifier[]> {
    return queryAll(
      "SELECT * FROM trusted_verifiers WHERE estate_id = ? ORDER BY created_at ASC",
      [estateId]
    ).map(mapVerifier);
  },
  async listVerifiersByUser(userId: string): Promise<TrustedVerifier[]> {
    return queryAll(
      "SELECT * FROM trusted_verifiers WHERE user_id = ? ORDER BY created_at DESC",
      [userId]
    ).map(mapVerifier);
  },
  async getVerifierById(id: string): Promise<TrustedVerifier | null> {
    const r = queryOne("SELECT * FROM trusted_verifiers WHERE id = ?", [id]);
    return r ? mapVerifier(r) : null;
  },
  async createVerifier(
    input: Omit<
      TrustedVerifier,
      "id" | "invited_at" | "accepted_at" | "revoked_at" | "created_at" | "updated_at"
    > & { id?: string; accepted_at?: string | null }
  ): Promise<TrustedVerifier> {
    const id = input.id ?? crypto.randomUUID();
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO trusted_verifiers (
          id, estate_id, owner_id, user_id, full_name, email, relationship, status,
          invited_at, accepted_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.estate_id,
        input.owner_id,
        input.user_id,
        input.full_name,
        input.email.toLowerCase(),
        input.relationship,
        input.status,
        now,
        input.accepted_at ?? null,
        now,
        now
      );
    return (await this.getVerifierById(id))!;
  },
  async updateVerifierIfStatus(id: string, expectedStatus: TrustedVerifier["status"], patch: Partial<{
      user_id: string | null;
      status: TrustedVerifier["status"];
      accepted_at: string | null;
      revoked_at: string | null;
    }>) {
    return this.updateVerifier(id, patch, expectedStatus);
  },
  async updateVerifier(
    id: string,
    patch: Partial<{
      user_id: string | null;
      status: TrustedVerifier["status"];
      accepted_at: string | null;
      revoked_at: string | null;
    }>,
    expectedStatus?: TrustedVerifier["status"]
  ): Promise<TrustedVerifier | null> {
    const row = updateWhere("trusted_verifiers", id, patch, expectedStatus);
    return row ? mapVerifier(row) : null;
  },

  async listInvitationsByEmail(email: string): Promise<Invitation[]> {
    return queryAll(
      "SELECT * FROM invitations WHERE LOWER(invitee_email) = LOWER(?) ORDER BY created_at DESC",
      [email]
    ).map(mapInvitation);
  },
  async listInvitationsByEstate(estateId: string): Promise<Invitation[]> {
    return queryAll(
      "SELECT * FROM invitations WHERE estate_id = ? ORDER BY created_at DESC",
      [estateId]
    ).map(mapInvitation);
  },
  async getInvitationByTokenHash(hash: string): Promise<Invitation | null> {
    const r = queryOne("SELECT * FROM invitations WHERE token_hash = ?", [hash]);
    return r ? mapInvitation(r) : null;
  },
  async getInvitationById(id: string): Promise<Invitation | null> {
    const r = queryOne("SELECT * FROM invitations WHERE id = ?", [id]);
    return r ? mapInvitation(r) : null;
  },
  async createInvitation(
    input: Omit<Invitation, "id" | "responded_at" | "created_at" | "updated_at">
  ): Promise<Invitation> {
    const id = crypto.randomUUID();
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO invitations (
          id, estate_id, invited_by, invitee_email, invitee_name, role_type,
          target_record_id, token_hash, status, expires_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.estate_id,
        input.invited_by,
        input.invitee_email.toLowerCase(),
        input.invitee_name,
        input.role_type,
        input.target_record_id,
        input.token_hash,
        input.status,
        input.expires_at,
        now,
        now
      );
    return (await this.getInvitationById(id))!;
  },
  async cancelPendingInvitationsForTarget(id: string) {
    getLocalDb().prepare("UPDATE invitations SET status='revoked', updated_at=? WHERE target_record_id=? AND status='pending'")
      .run(nowIso(), id);
  },
  async reinviteRole(table: "beneficiaries" | "trusted_verifiers", id: string,
    input: Pick<Beneficiary, "full_name" | "relationship" | "user_id" | "estate_id">) {
    const now = new Date().toISOString();
    const row = queryOne(`UPDATE ${table} SET status='invited', accepted_at=NULL, revoked_at=NULL,
      invited_at=?, updated_at=?, full_name=?, relationship=?, user_id=?
      WHERE id=? AND estate_id=? AND status IN ('declined','revoked') RETURNING *`,
      [now, now, input.full_name, input.relationship, input.user_id, id, input.estate_id]);
    if (!row) return null;
    return table === "beneficiaries" ? mapBeneficiary(row) : mapVerifier(row);
  },
  async updateInvitationIfPending(id: string, status: "accepted" | "declined" | "expired", userId: string) {
    return runInTransaction((db) => {
      const now = nowIso();
      const row = queryOne(`UPDATE invitations SET status=?, responded_at=?, updated_at=?
        WHERE id=? AND status='pending' AND (expires_at > ? OR ?='expired') RETURNING *`,
        [status, now, now, id, now, status]);
      if (!row) return null;
      const inv = mapInvitation(row);
      if (status === "expired") return inv;
      const table = inv.role_type === "beneficiary" ? "beneficiaries" : "trusted_verifiers";
      const change = db.prepare(`UPDATE ${table} SET status=?, user_id=?, accepted_at=?, updated_at=?
        WHERE id=? AND estate_id=? AND status='invited' AND revoked_at IS NULL AND lower(email)=lower(?)`)
        .run(status, userId, status === "accepted" ? now : null, now, inv.target_record_id, inv.estate_id, inv.invitee_email);
      if (!change.changes) throw new Forbidden("Forbidden: Invitation target unavailable.");
      return inv;
    });
  },

  async getAssetPermissionById(id: string) {
    const row = queryOne("SELECT * FROM asset_permissions WHERE id = ? AND revoked_at IS NULL", [id]);
    return row ? mapAssetPermission(row) : null;
  },
  async listAssetPermissionsByEstate(estateId: string): Promise<AssetPermission[]> {
    return queryAll(
      "SELECT * FROM asset_permissions WHERE estate_id = ? AND revoked_at IS NULL ORDER BY created_at DESC",
      [estateId]
    ).map(mapAssetPermission);
  },
  async listAssetPermissionsByBeneficiary(
    beneficiaryId: string
  ): Promise<AssetPermission[]> {
    return queryAll(
      "SELECT * FROM asset_permissions WHERE beneficiary_id = ? AND revoked_at IS NULL",
      [beneficiaryId]
    ).map(mapAssetPermission);
  },
  async upsertAssetPermission(input: {
    estate_id: string;
    asset_id: string;
    beneficiary_id: string;
    permission_level: AssetPermission["permission_level"];
    granted_by: string;
  }): Promise<AssetPermission> {
    const existing = queryOne(
      "SELECT * FROM asset_permissions WHERE asset_id = ? AND beneficiary_id = ?",
      [input.asset_id, input.beneficiary_id]
    );
    const now = nowIso();
    if (existing) {
      getLocalDb()
        .prepare(
          `UPDATE asset_permissions SET permission_level = ?, granted_by = ?, revoked_at = NULL, updated_at = ? WHERE id = ?`
        )
        .run(input.permission_level, input.granted_by, now, String(existing.id));
      return mapAssetPermission(
        queryOne("SELECT * FROM asset_permissions WHERE id = ?", [String(existing.id)])!
      );
    }
    const id = crypto.randomUUID();
    getLocalDb()
      .prepare(
        `INSERT INTO asset_permissions (
          id, estate_id, asset_id, beneficiary_id, permission_level, granted_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.estate_id,
        input.asset_id,
        input.beneficiary_id,
        input.permission_level,
        input.granted_by,
        now,
        now
      );
    return mapAssetPermission(
      queryOne("SELECT * FROM asset_permissions WHERE id = ?", [id])!
    );
  },
  async revokeAssetPermission(id: string, estateId: string): Promise<boolean> {
    const now = nowIso();
    return getLocalDb()
      .prepare("UPDATE asset_permissions SET revoked_at = ?, updated_at = ? WHERE id = ? AND estate_id = ? AND revoked_at IS NULL")
      .run(now, now, id, estateId).changes === 1;
  },

  // ---- Check-ins ----
  async getCheckinSettingsByEstate(estateId: string): Promise<CheckinSettings | null> {
    const r = queryOne("SELECT * FROM checkin_settings WHERE estate_id = ?", [estateId]);
    return r ? mapCheckinSettings(r) : null;
  },
  async listCheckinSettingsForSweep() {
    return queryAll("SELECT * FROM checkin_settings WHERE status IN ('active','overdue')").map(mapCheckinSettings);
  },
  async claimCheckin(current: CheckinSettings, next: CheckinSettings) {
    return runInTransaction((db) => {
      const result = db.prepare(`UPDATE checkin_settings SET status=?, grace_expires_at=?,
        reminder_sent_count=?, last_reminder_at=?, updated_at=?
        WHERE id=? AND status=? AND next_checkin_due_at=? AND reminder_sent_count=? AND updated_at=?
        AND EXISTS (SELECT 1 FROM estates WHERE id=checkin_settings.estate_id
          AND owner_id=checkin_settings.owner_id AND status IN ('active','checkin_overdue'))`)
        .run(next.status, next.grace_expires_at, next.reminder_sent_count, next.last_reminder_at ?? null,
          nowIso(), current.id, current.status, current.next_checkin_due_at, current.reminder_sent_count, current.updated_at);
      if (!result.changes) return false;
      if (current.status !== next.status) {
        db.prepare("UPDATE estates SET status=?, updated_at=? WHERE id=?")
          .run(next.status === "overdue" ? "checkin_overdue" : "verification_required", nowIso(), current.estate_id);
      }
      return true;
    });
  },
  async saveCheckinConfiguration(config: CheckinConfiguration): Promise<CheckinSettings> {
    const now = nowIso();
    const due = new Date(Date.now() + config.interval_days * 86400000).toISOString();
    const row = getLocalDb().prepare(`INSERT INTO checkin_settings
      (id, estate_id, owner_id, interval_days, interval_preset, grace_period_days, required_verifier_approvals, waiting_period_hours, next_checkin_due_at, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, coalesce(?, 'active'), ?, ?)
      ON CONFLICT(estate_id) DO UPDATE SET
        interval_days=excluded.interval_days,
        interval_preset=excluded.interval_preset,
        grace_period_days=excluded.grace_period_days,
        required_verifier_approvals=excluded.required_verifier_approvals,
        waiting_period_hours=excluded.waiting_period_hours,
        status=CASE WHEN checkin_settings.status IN ('active','paused') THEN coalesce(?, checkin_settings.status)
          ELSE checkin_settings.status END, updated_at=excluded.updated_at
      RETURNING *`).get(crypto.randomUUID(), config.estate_id, config.owner_id, config.interval_days,
        config.interval_preset, config.grace_period_days, config.required_verifier_approvals,
        config.waiting_period_hours, due, config.status ?? null, now, now, config.status ?? null);
    return mapCheckinSettings(row!);
  },
  async upsertCheckinSettings(
    input: Omit<CheckinSettings, "id" | "created_at" | "updated_at">
  ): Promise<CheckinSettings> {
    const existing = await this.getCheckinSettingsByEstate(input.estate_id);
    const now = nowIso();
    if (existing) {
      getLocalDb()
        .prepare(
          `UPDATE checkin_settings SET
            interval_days = ?, interval_preset = ?, grace_period_days = ?,
            required_verifier_approvals = ?, waiting_period_hours = ?,
            next_checkin_due_at = ?, last_checkin_at = ?, grace_expires_at = ?,
            reminder_sent_count = ?, last_reminder_at = ?, status = ?, updated_at = ?
          WHERE estate_id = ?`
        )
        .run(
          input.interval_days,
          input.interval_preset,
          input.grace_period_days,
          input.required_verifier_approvals,
          input.waiting_period_hours,
          input.next_checkin_due_at,
          input.last_checkin_at,
          input.grace_expires_at,
          input.reminder_sent_count,
          input.last_reminder_at ?? null,
          input.status,
          now,
          input.estate_id
        );
      return (await this.getCheckinSettingsByEstate(input.estate_id))!;
    }
    const id = crypto.randomUUID();
    getLocalDb()
      .prepare(
        `INSERT INTO checkin_settings (
          id, estate_id, owner_id, interval_days, interval_preset, grace_period_days,
          required_verifier_approvals, waiting_period_hours, next_checkin_due_at,
          last_checkin_at, grace_expires_at, reminder_sent_count, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.estate_id,
        input.owner_id,
        input.interval_days,
        input.interval_preset,
        input.grace_period_days,
        input.required_verifier_approvals,
        input.waiting_period_hours,
        input.next_checkin_due_at,
        input.last_checkin_at,
        input.grace_expires_at,
        input.reminder_sent_count,
        input.status,
        now,
        now
      );
    return (await this.getCheckinSettingsByEstate(input.estate_id))!;
  },
  async listCheckinHistoryByEstate(estateId: string): Promise<CheckinHistoryItem[]> {
    return queryAll(
      "SELECT * FROM checkin_history WHERE estate_id = ? ORDER BY created_at DESC LIMIT 50",
      [estateId]
    ).map(mapCheckinHistory);
  },
  async createCheckinHistory(
    input: Omit<CheckinHistoryItem, "id" | "created_at">
  ): Promise<void> {
    getLocalDb()
      .prepare(
        `INSERT INTO checkin_history (id, estate_id, owner_id, action, notes, performed_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        crypto.randomUUID(),
        input.estate_id,
        input.owner_id,
        input.action,
        input.notes,
        input.performed_by,
        nowIso()
      );
  },

  // ---- Access Requests, Votes, Evidence, Grants ----
  async listAccessRequestsByEstate(estateId: string): Promise<AccessRequest[]> {
    return queryAll(
      "SELECT * FROM access_requests WHERE estate_id = ? ORDER BY submitted_at DESC",
      [estateId]
    ).map(mapAccessRequest);
  },
  async listAccessRequestsByRequester(userId: string): Promise<AccessRequest[]> {
    return queryAll(
      "SELECT * FROM access_requests WHERE requester_user_id = ? ORDER BY submitted_at DESC",
      [userId]
    ).map(mapAccessRequest);
  },
  async listAllAccessRequests(): Promise<AccessRequest[]> {
    return queryAll("SELECT * FROM access_requests ORDER BY submitted_at DESC").map(
      mapAccessRequest
    );
  },
  async getAccessRequestById(id: string): Promise<AccessRequest | null> {
    const r = queryOne("SELECT * FROM access_requests WHERE id = ?", [id]);
    return r ? mapAccessRequest(r) : null;
  },
  async createAccessRequestWithAssets(
    input: Omit<
      AccessRequest,
      | "id"
      | "approved_at"
      | "waiting_period_ends_at"
      | "access_granted_at"
      | "cancelled_by_owner_at"
      | "cancellation_reason"
      | "created_at"
      | "updated_at"
    >,
    assetIds: string[]
  ): Promise<AccessRequest> {
    const id = crypto.randomUUID();
    const now = nowIso();
    runInTransaction((db) => {
      const duplicate = db.prepare(`SELECT 1 FROM access_requests r JOIN request_assets ra ON ra.access_request_id=r.id
        WHERE r.estate_id=? AND r.beneficiary_id=? AND ra.asset_id=?
        AND r.status IN ('submitted','awaiting_verification','under_review','additional_evidence_required','approved')`);
      if (assetIds.some((assetId) => duplicate.get(input.estate_id, input.beneficiary_id, assetId))) {
        throw new Conflict("An access request is already open for this asset.");
      }
      db.prepare(
        `INSERT INTO access_requests (
          id, estate_id, beneficiary_id, requester_user_id, reason, explanation, status,
          required_approvals_snapshot, waiting_period_hours_snapshot, submitted_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        input.estate_id,
        input.beneficiary_id,
        input.requester_user_id,
        input.reason,
        input.explanation,
        input.status,
        input.required_approvals_snapshot,
        input.waiting_period_hours_snapshot,
        input.submitted_at,
        now,
        now
      );

      for (const assetId of assetIds) {
        db.prepare(
          `INSERT INTO request_assets (id, access_request_id, asset_id, created_at) VALUES (?, ?, ?, ?)`
        ).run(crypto.randomUUID(), id, assetId, now);
      }
    });
    return (await this.getAccessRequestById(id))!;
  },
  async updateAccessRequestIfStatus(id: string, expectedStatus: AccessRequest["status"], patch: Partial<{
      status: AccessRequest["status"];
      approved_at: string | null;
      waiting_period_ends_at: string | null;
      access_granted_at: string | null;
      cancelled_by_owner_at: string | null;
      cancellation_reason: string | null;
    }>) {
    return this.updateAccessRequest(id, patch, expectedStatus);
  },
  async updateAccessRequest(
    id: string,
    patch: Partial<{
      status: AccessRequest["status"];
      approved_at: string | null;
      waiting_period_ends_at: string | null;
      access_granted_at: string | null;
      cancelled_by_owner_at: string | null;
      cancellation_reason: string | null;
    }>,
    expectedStatus?: AccessRequest["status"]
  ): Promise<AccessRequest | null> {
    const row = updateWhere("access_requests", id, patch, expectedStatus);
    return row ? mapAccessRequest(row) : null;
  },
  async listRequestAssetIds(requestId: string): Promise<string[]> {
    return queryAll("SELECT asset_id FROM request_assets WHERE access_request_id = ?", [
      requestId,
    ]).map((r) => String(r.asset_id));
  },

  async listVerificationVotesByRequest(requestId: string): Promise<VerificationVote[]> {
    return queryAll(
      "SELECT * FROM verification_votes WHERE access_request_id = ? ORDER BY voted_at ASC",
      [requestId]
    ).map(mapVerificationVote);
  },
  async listVerificationVotesByVerifierUser(
    verifierUserId: string
  ): Promise<VerificationVote[]> {
    return queryAll(
      "SELECT * FROM verification_votes WHERE verifier_user_id = ? ORDER BY voted_at DESC",
      [verifierUserId]
    ).map(mapVerificationVote);
  },
  async cancelAccessRequestAtomic(id: string, owner: string, reason: string) {
    return runInTransaction((db) => {
      const now = nowIso();
      const row = queryOne(`UPDATE access_requests SET status='cancelled', cancelled_by_owner_at=?,
        cancellation_reason=?, updated_at=? WHERE id=?
        AND status NOT IN ('cancelled','rejected','access_granted','expired','revoked')
        AND estate_id IN (SELECT id FROM estates WHERE owner_id=?) RETURNING *`,
        [now, reason, now, id, owner]);
      if (!row) throw new Conflict("Cannot cancel request in its current state.");
      db.prepare(`UPDATE access_grants SET status='revoked', revoked_at=?, revoked_by=?, updated_at=?
        WHERE access_request_id=? AND status='active'`).run(now, owner, now, id);
      return mapAccessRequest(row);
    });
  },
  async castVerificationVoteAtomic(input: {
    requestId: string;
    verifierUserId: string;
    decision: VerificationDecision;
    comment: string;
  }): Promise<{
    request: AccessRequest;
    approveCount: number;
    rejectCount: number;
  }> {
    return runInTransaction((db) => {
      const reqRow = db
        .prepare("SELECT * FROM access_requests WHERE id = ?")
        .get(input.requestId) as Row | undefined;
      if (!reqRow) {
        throw new NotFound("Access request not found.");
      }
      const req = mapAccessRequest(reqRow);
      if (
        ["approved", "cancelled", "rejected", "expired", "revoked", "access_granted"].includes(
          req.status
        )
      ) {
        throw new Conflict(`Request is already in '${req.status}' state and cannot accept votes.`);
      }
      if (req.requester_user_id === input.verifierUserId) {
        throw new Forbidden("Self-verification by the requesting beneficiary is forbidden.");
      }
      const verifierRow = db
        .prepare(
          "SELECT * FROM trusted_verifiers WHERE estate_id = ? AND user_id = ? AND status = 'accepted'"
        )
        .get(req.estate_id, input.verifierUserId) as Row | undefined;
      if (!verifierRow) {
        throw new Forbidden("You are not an accepted trusted verifier for this estate.");
      }
      const existingVote = db
        .prepare(
          "SELECT id FROM verification_votes WHERE access_request_id = ? AND verifier_id = ?"
        )
        .get(input.requestId, String(verifierRow.id));
      if (existingVote) {
        throw new Conflict("Duplicate verification vote rejected.");
      }

      const now = nowIso();
      db.prepare(
        `INSERT INTO verification_votes (
          id, access_request_id, estate_id, verifier_id, verifier_user_id, decision, comment, voted_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        input.requestId,
        req.estate_id,
        String(verifierRow.id),
        input.verifierUserId,
        input.decision,
        input.comment,
        now,
        now
      );

      const countsRow = db
        .prepare(
          `SELECT
            COUNT(DISTINCT CASE WHEN decision = 'approve' THEN tv.user_id END) AS approvals,
            COUNT(DISTINCT CASE WHEN decision = 'reject' THEN tv.user_id END) AS rejections
           FROM verification_votes v JOIN trusted_verifiers tv ON tv.id=v.verifier_id
             AND tv.estate_id=v.estate_id AND tv.user_id=v.verifier_user_id AND tv.status='accepted'
           WHERE v.access_request_id = ?`
        )
        .get(input.requestId) as Row;
      const approveCount = Number(countsRow.approvals ?? 0);
      const rejectCount = Number(countsRow.rejections ?? 0);

      let newStatus: AccessRequest["status"] = "under_review";
      let approvedAt: string | null = req.approved_at;
      let waitingEndsAt: string | null = req.waiting_period_ends_at;

      const active = Number(queryOne(`SELECT COUNT(DISTINCT user_id) AS n FROM trusted_verifiers
        WHERE estate_id=? AND status='accepted' AND user_id<>?`, [req.estate_id, req.requester_user_id])?.n);
      if (input.decision === "request_more_evidence") {
        newStatus = "additional_evidence_required";
      } else if (approveCount >= req.required_approvals_snapshot) {
        newStatus = "approved";
        approvedAt = now;
        waitingEndsAt = new Date(
          Date.now() + req.waiting_period_hours_snapshot * 3600 * 1000
        ).toISOString();
      } else if (active - rejectCount < req.required_approvals_snapshot) {
        newStatus = "rejected";
      }

      db.prepare(
        `UPDATE access_requests SET status = ?, approved_at = ?, waiting_period_ends_at = ?, updated_at = ? WHERE id = ?`
      ).run(newStatus, approvedAt, waitingEndsAt, now, input.requestId);

      const updated = mapAccessRequest(
        db
          .prepare("SELECT * FROM access_requests WHERE id = ?")
          .get(input.requestId) as Row
      );
      return { request: updated, approveCount, rejectCount };
    });
  },
  async finalizeWaitingPeriodReleaseAtomic(input: {
    requestId: string;
    grantDurationDays?: number;
  }): Promise<{ request: AccessRequest; grantedCount: number }> {
    const durationDays = input.grantDurationDays ?? 30;
    return runInTransaction((db) => {
      const reqRow = db
        .prepare("SELECT * FROM access_requests WHERE id = ?")
        .get(input.requestId) as Row | undefined;
      if (!reqRow) throw new NotFound("Access request not found.");
      const req = mapAccessRequest(reqRow);

      if (req.status !== "approved") {
        throw new Conflict(`Request must be approved before release (current: ${req.status}).`);
      }
      if (req.cancelled_by_owner_at) {
        throw new Conflict("Request was cancelled by the estate owner.");
      }
      if (
        !req.waiting_period_ends_at || !Number.isFinite(Date.parse(req.waiting_period_ends_at)) ||
        new Date(req.waiting_period_ends_at).getTime() > Date.now()
      ) {
        throw new Conflict("Waiting period has not expired yet.");
      }

      const approvals = queryOne(`SELECT COUNT(DISTINCT tv.user_id) AS n FROM verification_votes v
        JOIN trusted_verifiers tv ON tv.id=v.verifier_id AND tv.user_id=v.verifier_user_id
        WHERE v.access_request_id=? AND tv.estate_id=? AND tv.status='accepted' AND v.decision='approve'
          AND tv.user_id<>?`, [req.id, req.estate_id, req.requester_user_id]);
      if (Number(approvals?.n ?? 0) < req.required_approvals_snapshot) throw new Conflict("Active quorum required.");
      const benRow = db
        .prepare("SELECT * FROM beneficiaries WHERE id = ? AND estate_id=? AND user_id=? AND status = 'accepted'")
        .get(req.beneficiary_id, req.estate_id, req.requester_user_id) as Row | undefined;
      if (!benRow) {
        throw new Forbidden("Beneficiary is no longer accepted or active.");
      }

      const permRows = db
        .prepare(
          `SELECT ra.asset_id, ap.permission_level
           FROM request_assets ra
           JOIN asset_permissions ap
             ON ap.asset_id = ra.asset_id
            AND ap.beneficiary_id = ?
            AND ap.revoked_at IS NULL
           WHERE ra.access_request_id = ?`
        )
        .all(req.beneficiary_id, req.id) as Row[];

      if (permRows.length === 0) {
        throw new Forbidden("No active asset permissions remain for this request.");
      }

      const now = nowIso();
      const expiresAt = new Date(Date.now() + durationDays * 86400 * 1000).toISOString();
      let grantedCount = 0;

      for (const p of permRows) {
        const inserted = db.prepare(
          `INSERT OR IGNORE INTO access_grants (
            id, access_request_id, estate_id, beneficiary_id, asset_id,
            permission_level, status, granted_at, expires_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`
        ).run(
          crypto.randomUUID(),
          req.id,
          req.estate_id,
          req.beneficiary_id,
          String(p.asset_id),
          String(p.permission_level),
          now,
          expiresAt,
          now,
          now
        );
        grantedCount += Number(inserted.changes);
      }
      if (!grantedCount) throw new Conflict("No new grants created.");

      db.prepare(
        `UPDATE access_requests SET status = 'access_granted', access_granted_at = ?, updated_at = ? WHERE id = ?`
      ).run(now, now, req.id);
      db.prepare(`UPDATE estates SET status = 'access_released', updated_at = ? WHERE id = ?`).run(
        now,
        req.estate_id
      );
      db.prepare(
        `UPDATE legacy_messages SET status = 'released', updated_at = ?
         WHERE estate_id = ? AND beneficiary_id = ? AND status = 'sealed'
           AND (release_condition='upon_emergency_grant' OR ? IN ('deceased','incapacitated'))`
      ).run(now, req.estate_id, req.beneficiary_id, req.reason);

      const updated = mapAccessRequest(
        db.prepare("SELECT * FROM access_requests WHERE id = ?").get(req.id) as Row
      );
      return { request: updated, grantedCount };
    });
  },

  async listVerificationEvidenceByRequest(
    requestId: string
  ): Promise<VerificationEvidence[]> {
    return queryAll(
      "SELECT * FROM verification_evidence WHERE access_request_id = ? ORDER BY created_at DESC",
      [requestId]
    ).map(mapVerificationEvidence);
  },
  async getVerificationEvidenceById(id: string): Promise<VerificationEvidence | null> {
    const r = queryOne("SELECT * FROM verification_evidence WHERE id = ?", [id]);
    return r ? mapVerificationEvidence(r) : null;
  },
  async createVerificationEvidence(
    input: Omit<VerificationEvidence, "id" | "created_at"> & { id?: string }
  ): Promise<VerificationEvidence> {
    const id = input.id ?? crypto.randomUUID();
    getLocalDb()
      .prepare(
        `INSERT INTO verification_evidence (
          id, access_request_id, estate_id, uploaded_by, document_type, description,
          original_filename, mime_type, file_size_bytes, sha256_checksum,
          storage_bucket, storage_path, encryption_iv, encryption_auth_tag, encryption_key_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.access_request_id,
        input.estate_id,
        input.uploaded_by,
        input.document_type,
        input.description,
        input.original_filename,
        input.mime_type,
        input.file_size_bytes,
        input.sha256_checksum,
        input.storage_bucket,
        input.storage_path,
        input.encryption_iv,
        input.encryption_auth_tag,
        input.encryption_key_id,
        nowIso()
      );
    return (await this.getVerificationEvidenceById(id))!;
  },

  async getAccessGrantById(id: string): Promise<AccessGrant | null> {
    const row = queryOne("SELECT * FROM access_grants WHERE id=?", [id]);
    return row ? mapAccessGrant(row) : null;
  },
  async listAccessGrantsByEstate(estateId: string): Promise<AccessGrant[]> {
    return queryAll(
      "SELECT * FROM access_grants WHERE estate_id = ? ORDER BY granted_at DESC",
      [estateId]
    ).map(mapAccessGrant);
  },
  async listAccessGrantsByBeneficiary(beneficiaryId: string): Promise<AccessGrant[]> {
    return queryAll(
      "SELECT * FROM access_grants WHERE beneficiary_id = ? ORDER BY granted_at DESC",
      [beneficiaryId]
    ).map(mapAccessGrant);
  },
  async getActiveAccessGrantForAsset(
    beneficiaryId: string,
    assetId: string
  ): Promise<AccessGrant | null> {
    const r = queryOne(
      `SELECT * FROM access_grants
       WHERE beneficiary_id = ? AND asset_id = ? AND status = 'active' AND revoked_at IS NULL
       ORDER BY granted_at DESC LIMIT 1`,
      [beneficiaryId, assetId]
    );
    if (!r) return null;
    const grant = mapAccessGrant(r);
    if (new Date(grant.expires_at).getTime() <= Date.now()) {
      await this.updateAccessGrant(grant.id, { status: "expired" });
      return null;
    }
    return grant;
  },
  async updateAccessGrant(
    id: string,
    patch: Partial<{
      status: AccessGrant["status"];
      revoked_at: string | null;
      revoked_by: string | null;
    }>
  ): Promise<void> {
    updateWhere("access_grants", id, patch);
  },

  // ---- Notifications ----
  async countUnreadNotifications(userId: string) {
    return Number(queryOne("SELECT count(*) AS total FROM notifications WHERE user_id = ? AND is_read = 0", [userId])?.total);
  },
  async listNotificationsByUser(userId: string, limit = 50, cursor?: AuditPosition): Promise<NotificationItem[]> {
    const before = cursor ? " AND (created_at, id) < (?, ?)" : "";
    return queryAll(
      "SELECT * FROM notifications WHERE user_id = ?" + before + " ORDER BY created_at DESC, id DESC LIMIT ?",
      cursor ? [userId, cursor.created_at, cursor.id, limit] : [userId, limit]
    ).map(mapNotification);
  },
  async createNotification(
    input: Omit<NotificationItem, "id" | "is_read" | "read_at" | "created_at">
  ): Promise<NotificationItem> {
    const id = crypto.randomUUID();
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO notifications (
          id, user_id, estate_id, type, title, message, action_url,
          delivery_channel, email_subject, email_preview, delivery_error, is_read, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .run(
        id,
        input.user_id,
        input.estate_id,
        input.type,
        input.title,
        input.message,
        input.action_url,
        input.delivery_channel,
        input.email_subject,
        input.email_preview,
        input.delivery_error ?? null,
        now
      );
    return mapNotification(
      queryOne("SELECT * FROM notifications WHERE id = ?", [id])!
    );
  },
  async claimFailedNotifications(before: string, now: string) {
    return queryAll(`UPDATE notifications SET retry_count=retry_count+1,last_retry_at=?
      WHERE id IN (SELECT id FROM notifications WHERE delivery_channel='email_failed' AND retry_count<5
      AND (last_retry_at IS NULL OR last_retry_at<?)
      AND type IN ('missed_checkin','emergency_access_request','verification_approval','verification_rejection')
      ORDER BY created_at LIMIT 50) RETURNING *`, [now, before]).map(mapNotification);
  },
  async markEmailDelivered(id: string) {
    getLocalDb().prepare("UPDATE notifications SET delivery_channel='email_provider',delivery_error=NULL WHERE id=?").run(id);
  },
  async markNotificationRead(id: string, userId: string): Promise<void> {
    getLocalDb()
      .prepare(
        "UPDATE notifications SET is_read = 1, read_at = ? WHERE id = ? AND user_id = ?"
      )
      .run(nowIso(), id, userId);
  },
  async markAllNotificationsRead(userId: string): Promise<void> {
    getLocalDb()
      .prepare(
        "UPDATE notifications SET is_read = 1, read_at = ? WHERE user_id = ? AND is_read = 0"
      )
      .run(nowIso(), userId);
  },

  // ---- Audit Logs (append-only) ----
  async listAuditLogs(filter: {
    estateId?: string;
    actorId?: string;
    limit?: number;
    cursor?: AuditPosition;
  }): Promise<AuditLogEntry[]> {
    const limit = Math.min(200, filter.limit ?? 100);
    const clauses: string[] = [];
    const values: SqlParam[] = [];
    if (filter.estateId) { clauses.push("estate_id=?"); values.push(filter.estateId); }
    if (filter.actorId) { clauses.push("actor_id=?"); values.push(filter.actorId); }
    if (filter.cursor) {
      clauses.push("(created_at,id)<(?,?)");
      values.push(filter.cursor.created_at, filter.cursor.id);
    }
    const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
    return queryAll("SELECT * FROM audit_logs" + where + " ORDER BY created_at DESC,id DESC LIMIT ?", [...values,limit]).map(mapAuditLog);
  },
  async appendAuditLog(
    input: AuditLogEntry
  ): Promise<void> {
    getLocalDb()
      .prepare(
        `INSERT INTO audit_logs (
          id, estate_id, actor_id, actor_email, actor_role, action,
          resource_type, resource_id, status, metadata_json, ip_address, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.id,
        input.estate_id,
        input.actor_id,
        input.actor_email,
        input.actor_role,
        input.action,
        input.resource_type,
        input.resource_id,
        input.status,
        JSON.stringify(input.metadata_json ?? {}),
        input.ip_address,
        input.created_at
      );
  },

  // ---- Legacy Messages ----
  async listLegacyMessagesByEstate(estateId: string): Promise<LegacyMessage[]> {
    return queryAll(
      "SELECT * FROM legacy_messages WHERE estate_id = ? ORDER BY created_at DESC",
      [estateId]
    ).map(mapLegacyMessage);
  },
  async listLegacyMessagesForBeneficiary(
    beneficiaryId: string
  ): Promise<LegacyMessage[]> {
    return queryAll(
      "SELECT * FROM legacy_messages WHERE beneficiary_id = ? AND status = 'released' ORDER BY created_at DESC",
      [beneficiaryId]
    ).map(mapLegacyMessage);
  },
  async getLegacyMessageById(id: string): Promise<LegacyMessage | null> {
    const r = queryOne("SELECT * FROM legacy_messages WHERE id = ?", [id]);
    return r ? mapLegacyMessage(r) : null;
  },
  async createLegacyMessage(
    input: Omit<LegacyMessage, "id" | "created_at" | "updated_at"> & { id?: string }
  ): Promise<LegacyMessage> {
    const id = input.id ?? crypto.randomUUID();
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO legacy_messages (
          id, estate_id, owner_id, beneficiary_id, title, encrypted_body,
          body_iv, body_auth_tag, body_key_id, release_condition, status,
          attachment_filename, attachment_mime_type, attachment_size_bytes,
          attachment_storage_path, attachment_iv, attachment_auth_tag, attachment_key_id,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.estate_id,
        input.owner_id,
        input.beneficiary_id,
        input.title,
        input.encrypted_body,
        input.body_iv,
        input.body_auth_tag,
        input.body_key_id,
        input.release_condition,
        input.status,
        input.attachment_filename,
        input.attachment_mime_type,
        input.attachment_size_bytes,
        input.attachment_storage_path,
        input.attachment_iv,
        input.attachment_auth_tag,
        input.attachment_key_id,
        now,
        now
      );
    return (await this.getLegacyMessageById(id))!;
  },
  async updateLegacyMessageStatus(
    id: string,
    status: LegacyMessage["status"]
  ): Promise<LegacyMessage | null> {
    getLocalDb()
      .prepare("UPDATE legacy_messages SET status = ?, updated_at = ? WHERE id = ?")
      .run(status, nowIso(), id);
    return this.getLegacyMessageById(id);
  },
  async deleteLegacyMessage(id: string): Promise<void> {
    getLocalDb().prepare("DELETE FROM legacy_messages WHERE id = ?").run(id);
  },

  // ---- Emergency Cards ----
  async getEmergencyCardByEstate(estateId: string): Promise<EmergencyCard | null> {
    const r = queryOne("SELECT * FROM emergency_cards WHERE estate_id = ?", [estateId]);
    return r ? mapEmergencyCard(r) : null;
  },
  async getEmergencyCardByToken(token: string): Promise<EmergencyCard | null> {
    const r = queryOne("SELECT * FROM emergency_cards WHERE public_token = ?", [token]);
    return r ? mapEmergencyCard(r) : null;
  },
  async upsertEmergencyCard(
    input: Omit<EmergencyCard, "id" | "created_at" | "updated_at">
  ): Promise<EmergencyCard> {
    const existing = await this.getEmergencyCardByEstate(input.estate_id);
    const now = nowIso();
    if (existing) {
      getLocalDb()
        .prepare(
          `UPDATE emergency_cards SET
            public_token = ?, preferred_name = ?, emergency_contact_name = ?,
            emergency_contact_phone = ?, blood_group = ?, medical_notes = ?,
            emergency_contacts_json = ?, general_instructions = ?,
            show_blood_group = ?, show_allergies = ?, show_emergency_contacts = ?,
            is_active = ?, revoked_at = ?, last_rotated_at = ?, updated_at = ?
          WHERE estate_id = ?`
        )
        .run(
          input.public_token,
          input.preferred_name,
          input.emergency_contact_name,
          input.emergency_contact_phone,
          input.blood_group,
          input.medical_notes,
          JSON.stringify(input.emergency_contacts),
          input.general_instructions,
          input.show_blood_group ? 1 : 0,
          input.show_allergies ? 1 : 0,
          input.show_emergency_contacts ? 1 : 0,
          input.is_active ? 1 : 0,
          input.revoked_at,
          input.last_rotated_at,
          now,
          input.estate_id
        );
      return (await this.getEmergencyCardByEstate(input.estate_id))!;
    }
    const id = crypto.randomUUID();
    getLocalDb()
      .prepare(
        `INSERT INTO emergency_cards (
          id, estate_id, owner_id, public_token, preferred_name, emergency_contact_name,
          emergency_contact_phone, blood_group, medical_notes, emergency_contacts_json,
          general_instructions, show_blood_group, show_allergies, show_emergency_contacts,
          is_active, revoked_at, last_rotated_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.estate_id,
        input.owner_id,
        input.public_token,
        input.preferred_name,
        input.emergency_contact_name,
        input.emergency_contact_phone,
        input.blood_group,
        input.medical_notes,
        JSON.stringify(input.emergency_contacts),
        input.general_instructions,
        input.show_blood_group ? 1 : 0,
        input.show_allergies ? 1 : 0,
        input.show_emergency_contacts ? 1 : 0,
        input.is_active ? 1 : 0,
        input.revoked_at,
        input.last_rotated_at,
        now,
        now
      );
    return (await this.getEmergencyCardByEstate(input.estate_id))!;
  },

  async listEstateFeatureRecords(
    estateId: string,
    recordType: EstateFeatureRecordType
  ): Promise<EstateFeatureRecord[]> {
    return queryAll(
      `SELECT * FROM estate_feature_records
       WHERE estate_id = ? AND record_type = ? ORDER BY created_at DESC`,
      [estateId, recordType]
    ).map(mapEstateFeatureRecord);
  },
  async getEstateFeatureRecord(
    estateId: string,
    recordType: EstateFeatureRecordType,
    recordKey: string
  ): Promise<EstateFeatureRecord | null> {
    const row = queryOne(
      `SELECT * FROM estate_feature_records
       WHERE estate_id = ? AND record_type = ? AND record_key = ?`,
      [estateId, recordType, recordKey]
    );
    return row ? mapEstateFeatureRecord(row) : null;
  },
  async listEstateFeatureRecordsByKey(
    recordType: EstateFeatureRecordType,
    recordKey: string
  ): Promise<EstateFeatureRecord[]> {
    return queryAll(
      `SELECT * FROM estate_feature_records
       WHERE record_type = ? AND record_key = ? ORDER BY created_at DESC`,
      [recordType, recordKey]
    ).map(mapEstateFeatureRecord);
  },
  async upsertEstateFeatureRecord(input: {
    estate_id: string;
    owner_id: string;
    record_type: EstateFeatureRecordType;
    record_key: string;
    payload: Record<string, unknown>;
  }): Promise<EstateFeatureRecord> {
    const existing = await this.getEstateFeatureRecord(
      input.estate_id,
      input.record_type,
      input.record_key
    );
    const now = nowIso();
    if (existing) {
      getLocalDb()
        .prepare(
          "UPDATE estate_feature_records SET payload_json = ?, updated_at = ? WHERE id = ?"
        )
        .run(JSON.stringify(input.payload), now, existing.id);
    } else {
      getLocalDb()
        .prepare(
          `INSERT INTO estate_feature_records (
            id, estate_id, owner_id, record_type, record_key, payload_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          crypto.randomUUID(),
          input.estate_id,
          input.owner_id,
          input.record_type,
          input.record_key,
          JSON.stringify(input.payload),
          now,
          now
        );
    }
    const saved = await this.getEstateFeatureRecord(
      input.estate_id,
      input.record_type,
      input.record_key
    );
    if (!saved) throw new Error("Failed to save estate feature record.");
    return saved;
  },
  async deleteEstateFeatureRecord(
    estateId: string,
    recordType: EstateFeatureRecordType,
    recordKey: string
  ): Promise<void> {
    getLocalDb()
      .prepare(
        `DELETE FROM estate_feature_records
         WHERE estate_id = ? AND record_type = ? AND record_key = ?`
      )
      .run(estateId, recordType, recordKey);
  },

  // ---- Misuse Reports ----
  async listMisuseReports(): Promise<MisuseReport[]> {
    return queryAll("SELECT * FROM misuse_reports ORDER BY created_at DESC").map(
      mapMisuseReport
    );
  },
  async createMisuseReport(
    input: Omit<MisuseReport, "id" | "admin_notes" | "resolved_by" | "created_at" | "updated_at">
  ): Promise<MisuseReport> {
    const id = crypto.randomUUID();
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO misuse_reports (
          id, estate_id, reported_by, target_user_id, category, details, status, admin_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?)`
      )
      .run(
        id,
        input.estate_id,
        input.reported_by,
        input.target_user_id,
        input.category,
        input.details,
        input.status,
        now,
        now
      );
    return mapMisuseReport(
      queryOne("SELECT * FROM misuse_reports WHERE id = ?", [id])!
    );
  },
  async updateMisuseReport(
    id: string,
    patch: Partial<{
      status: MisuseReport["status"];
      admin_notes: string;
      resolved_by: string | null;
    }>
  ): Promise<MisuseReport | null> {
    const row = updateWhere("misuse_reports", id, patch);
    return row ? mapMisuseReport(row) : null;
  },

  // ---- Demo Reset ----
  async purgeDemoData(): Promise<{
    assetPaths: string[];
    evidencePaths: string[];
    legacyPaths: string[];
  }> {
    const demoEstates = queryAll("SELECT id FROM estates WHERE is_demo = 1");
    const estateIds = demoEstates.map((r) => String(r.id));
    const assetPaths: string[] = [];
    const evidencePaths: string[] = [];
    const legacyPaths: string[] = [];

    for (const eid of estateIds) {
      queryAll("SELECT storage_path FROM asset_files WHERE estate_id = ?", [eid]).forEach(
        (r) => assetPaths.push(String(r.storage_path))
      );
      queryAll("SELECT storage_path FROM verification_evidence WHERE estate_id = ?", [
        eid,
      ]).forEach((r) => evidencePaths.push(String(r.storage_path)));
      queryAll(
        "SELECT attachment_storage_path FROM legacy_messages WHERE estate_id = ? AND attachment_storage_path IS NOT NULL",
        [eid]
      ).forEach((r) => legacyPaths.push(String(r.attachment_storage_path)));
    }

    runInTransaction((db) => {
      db.prepare("DELETE FROM estates WHERE is_demo = 1").run();
      db.prepare("DELETE FROM profiles WHERE is_demo_account = 1").run();
    });

    return { assetPaths, evidencePaths, legacyPaths };
  },
};
