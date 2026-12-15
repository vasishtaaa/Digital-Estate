import crypto from "node:crypto";
import {
  evaluateVerificationVote,
  evaluateWaitingPeriodRelease,
} from "@/lib/services/access-engine";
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
      mfa_enabled: boolean;
      mfa_secret_encrypted: string | null;
      failed_login_attempts: number;
      locked_until: string | null;
    }>
  ): Promise<Profile | null> {
    const existing = await this.getProfileById(id);
    if (!existing) return null;
    const now = nowIso();
    getLocalDb()
      .prepare(
        `UPDATE profiles SET
          full_name = ?, preferred_name = ?, phone = ?, account_status = ?,
          email_verified = ?, mfa_enabled = ?, mfa_secret_encrypted = ?,
          failed_login_attempts = ?, locked_until = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        patch.full_name ?? existing.full_name,
        patch.preferred_name !== undefined ? patch.preferred_name : existing.preferred_name,
        patch.phone !== undefined ? patch.phone : existing.phone,
        patch.account_status ?? existing.account_status,
        (patch.email_verified ?? existing.email_verified) ? 1 : 0,
        (patch.mfa_enabled ?? existing.mfa_enabled) ? 1 : 0,
        patch.mfa_secret_encrypted !== undefined
          ? patch.mfa_secret_encrypted
          : (existing.mfa_secret_encrypted ?? null),
        patch.failed_login_attempts ?? existing.failed_login_attempts,
        patch.locked_until !== undefined ? patch.locked_until : existing.locked_until,
        now,
        id
      );
    return this.getProfileById(id);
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
          user_id, password_hash, password_salt, email_verification_token_hash, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.userId,
        input.passwordHash,
        input.passwordSalt,
        input.emailVerificationTokenHash,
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
  async findCredentialsByVerifyTokenHash(hash: string): Promise<LocalAuthCredentials | null> {
    const r = queryOne(
      "SELECT * FROM local_auth_credentials WHERE email_verification_token_hash = ?",
      [hash]
    );
    if (!r) return null;
    return this.getLocalCredentials(String(r.user_id));
  },
  async findCredentialsByResetTokenHash(hash: string): Promise<LocalAuthCredentials | null> {
    const r = queryOne("SELECT * FROM local_auth_credentials WHERE reset_token_hash = ?", [
      hash,
    ]);
    if (!r) return null;
    return this.getLocalCredentials(String(r.user_id));
  },
  async updateLocalCredentials(
    userId: string,
    patch: Partial<{
      password_hash: string;
      password_salt: string;
      email_verification_token_hash: string | null;
      reset_token_hash: string | null;
      reset_token_expires_at: string | null;
    }>
  ): Promise<void> {
    const existing = await this.getLocalCredentials(userId);
    if (!existing) return;
    getLocalDb()
      .prepare(
        `UPDATE local_auth_credentials SET
          password_hash = ?, password_salt = ?, email_verification_token_hash = ?,
          reset_token_hash = ?, reset_token_expires_at = ?, updated_at = ?
        WHERE user_id = ?`
      )
      .run(
        patch.password_hash ?? existing.password_hash,
        patch.password_salt ?? existing.password_salt,
        patch.email_verification_token_hash !== undefined
          ? patch.email_verification_token_hash
          : existing.email_verification_token_hash,
        patch.reset_token_hash !== undefined
          ? patch.reset_token_hash
          : existing.reset_token_hash,
        patch.reset_token_expires_at !== undefined
          ? patch.reset_token_expires_at
          : existing.reset_token_expires_at,
        nowIso(),
        userId
      );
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
    is_demo?: boolean;
  }): Promise<Estate> {
    const id = input.id ?? crypto.randomUUID();
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO estates (
          id, owner_id, name, description, status, storage_quota_bytes, storage_used_bytes, is_demo, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'active', 104857600, 0, ?, ?, ?)`
      )
      .run(
        id,
        input.owner_id,
        input.name,
        input.description ?? "",
        input.is_demo ? 1 : 0,
        now,
        now
      );
    return (await this.getEstateById(id))!;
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
    const existing = await this.getEstateById(id);
    if (!existing) return null;
    getLocalDb()
      .prepare(
        `UPDATE estates SET name = ?, description = ?, status = ?, storage_used_bytes = ?, updated_at = ? WHERE id = ?`
      )
      .run(
        patch.name ?? existing.name,
        patch.description ?? existing.description,
        patch.status ?? existing.status,
        patch.storage_used_bytes ?? existing.storage_used_bytes,
        nowIso(),
        id
      );
    return this.getEstateById(id);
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
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO assets (
          id, estate_id, owner_id, name, category, description, institution_name,
          masked_reference, estimated_value, currency, access_conditions,
          sensitivity_level, is_essential, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
    const existing = await this.getAssetById(id);
    if (!existing) return null;
    getLocalDb()
      .prepare(
        `UPDATE assets SET
          name = ?, category = ?, description = ?, institution_name = ?,
          masked_reference = ?, estimated_value = ?, currency = ?, access_conditions = ?,
          sensitivity_level = ?, is_essential = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        patch.name ?? existing.name,
        patch.category ?? existing.category,
        patch.description ?? existing.description,
        patch.institution_name ?? existing.institution_name,
        patch.masked_reference ?? existing.masked_reference,
        patch.estimated_value !== undefined
          ? patch.estimated_value
          : existing.estimated_value,
        patch.currency ?? existing.currency,
        patch.access_conditions ?? existing.access_conditions,
        patch.sensitivity_level ?? existing.sensitivity_level,
        (patch.is_essential ?? existing.is_essential) ? 1 : 0,
        nowIso(),
        id
      );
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
  async listBeneficiariesByUser(userId: string, email: string): Promise<Beneficiary[]> {
    return queryAll(
      "SELECT * FROM beneficiaries WHERE user_id = ? OR LOWER(email) = LOWER(?) ORDER BY created_at DESC",
      [userId, email]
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
  async updateBeneficiary(
    id: string,
    patch: Partial<{
      user_id: string | null;
      status: Beneficiary["status"];
      accepted_at: string | null;
      revoked_at: string | null;
    }>
  ): Promise<Beneficiary | null> {
    const existing = await this.getBeneficiaryById(id);
    if (!existing) return null;
    getLocalDb()
      .prepare(
        `UPDATE beneficiaries SET user_id = ?, status = ?, accepted_at = ?, revoked_at = ?, updated_at = ? WHERE id = ?`
      )
      .run(
        patch.user_id !== undefined ? patch.user_id : existing.user_id,
        patch.status ?? existing.status,
        patch.accepted_at !== undefined ? patch.accepted_at : existing.accepted_at,
        patch.revoked_at !== undefined ? patch.revoked_at : existing.revoked_at,
        nowIso(),
        id
      );
    return this.getBeneficiaryById(id);
  },

  async listVerifiersByEstate(estateId: string): Promise<TrustedVerifier[]> {
    return queryAll(
      "SELECT * FROM trusted_verifiers WHERE estate_id = ? ORDER BY created_at ASC",
      [estateId]
    ).map(mapVerifier);
  },
  async listVerifiersByUser(userId: string, email: string): Promise<TrustedVerifier[]> {
    return queryAll(
      "SELECT * FROM trusted_verifiers WHERE user_id = ? OR LOWER(email) = LOWER(?) ORDER BY created_at DESC",
      [userId, email]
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
  async updateVerifier(
    id: string,
    patch: Partial<{
      user_id: string | null;
      status: TrustedVerifier["status"];
      accepted_at: string | null;
      revoked_at: string | null;
    }>
  ): Promise<TrustedVerifier | null> {
    const existing = await this.getVerifierById(id);
    if (!existing) return null;
    getLocalDb()
      .prepare(
        `UPDATE trusted_verifiers SET user_id = ?, status = ?, accepted_at = ?, revoked_at = ?, updated_at = ? WHERE id = ?`
      )
      .run(
        patch.user_id !== undefined ? patch.user_id : existing.user_id,
        patch.status ?? existing.status,
        patch.accepted_at !== undefined ? patch.accepted_at : existing.accepted_at,
        patch.revoked_at !== undefined ? patch.revoked_at : existing.revoked_at,
        nowIso(),
        id
      );
    return this.getVerifierById(id);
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
  async updateInvitation(
    id: string,
    patch: Partial<{ status: Invitation["status"]; responded_at: string | null }>
  ): Promise<Invitation | null> {
    const existing = await this.getInvitationById(id);
    if (!existing) return null;
    getLocalDb()
      .prepare(
        `UPDATE invitations SET status = ?, responded_at = ?, updated_at = ? WHERE id = ?`
      )
      .run(
        patch.status ?? existing.status,
        patch.responded_at !== undefined ? patch.responded_at : existing.responded_at,
        nowIso(),
        id
      );
    return this.getInvitationById(id);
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
  async revokeAssetPermission(id: string): Promise<void> {
    const now = nowIso();
    getLocalDb()
      .prepare("UPDATE asset_permissions SET revoked_at = ?, updated_at = ? WHERE id = ?")
      .run(now, now, id);
  },

  // ---- Check-ins ----
  async getCheckinSettingsByEstate(estateId: string): Promise<CheckinSettings | null> {
    const r = queryOne("SELECT * FROM checkin_settings WHERE estate_id = ?", [estateId]);
    return r ? mapCheckinSettings(r) : null;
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
            reminder_sent_count = ?, status = ?, updated_at = ?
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
  async updateAccessRequest(
    id: string,
    patch: Partial<{
      status: AccessRequest["status"];
      approved_at: string | null;
      waiting_period_ends_at: string | null;
      access_granted_at: string | null;
      cancelled_by_owner_at: string | null;
      cancellation_reason: string | null;
    }>
  ): Promise<AccessRequest | null> {
    const existing = await this.getAccessRequestById(id);
    if (!existing) return null;
    getLocalDb()
      .prepare(
        `UPDATE access_requests SET
          status = ?, approved_at = ?, waiting_period_ends_at = ?, access_granted_at = ?,
          cancelled_by_owner_at = ?, cancellation_reason = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        patch.status ?? existing.status,
        patch.approved_at !== undefined ? patch.approved_at : existing.approved_at,
        patch.waiting_period_ends_at !== undefined
          ? patch.waiting_period_ends_at
          : existing.waiting_period_ends_at,
        patch.access_granted_at !== undefined
          ? patch.access_granted_at
          : existing.access_granted_at,
        patch.cancelled_by_owner_at !== undefined
          ? patch.cancelled_by_owner_at
          : existing.cancelled_by_owner_at,
        patch.cancellation_reason !== undefined
          ? patch.cancellation_reason
          : existing.cancellation_reason,
        nowIso(),
        id
      );
    return this.getAccessRequestById(id);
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
        throw new Error("Access request not found.");
      }
      const req = mapAccessRequest(reqRow);

      const verifierRow = db
        .prepare(
          "SELECT * FROM trusted_verifiers WHERE estate_id = ? AND user_id = ? AND status = 'accepted'"
        )
        .get(req.estate_id, input.verifierUserId) as Row | undefined;
      const verifier = verifierRow ? mapVerifier(verifierRow) : null;

      const existingVotes = (
        db
          .prepare("SELECT * FROM verification_votes WHERE access_request_id = ?")
          .all(input.requestId) as Row[]
      ).map(mapVerificationVote);

      const estateVerifiers = (
        db
          .prepare("SELECT id, relationship FROM trusted_verifiers WHERE estate_id = ?")
          .all(req.estate_id) as Row[]
      ).map((r) => ({ id: String(r.id), relationship: String(r.relationship) }));

      const evaluation = evaluateVerificationVote({
        request: req,
        verifier,
        verifierUserId: input.verifierUserId,
        existingVotes,
        estateVerifiers,
        decision: input.decision,
      });

      if (!evaluation.allowed || !verifier) {
        throw new Error(evaluation.allowed ? "Verifier not found." : evaluation.reason);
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
        verifier.id,
        input.verifierUserId,
        input.decision,
        input.comment,
        now,
        now
      );

      db.prepare(
        `UPDATE access_requests SET status = ?, approved_at = ?, waiting_period_ends_at = ?, updated_at = ? WHERE id = ?`
      ).run(
        evaluation.data.nextStatus,
        evaluation.data.approvedAt,
        evaluation.data.waitingPeriodEndsAt,
        now,
        input.requestId
      );

      const updated = mapAccessRequest(
        db
          .prepare("SELECT * FROM access_requests WHERE id = ?")
          .get(input.requestId) as Row
      );
      return {
        request: updated,
        approveCount: evaluation.data.approveCount,
        rejectCount: evaluation.data.rejectCount,
      };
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
      if (!reqRow) throw new Error("Access request not found.");
      const req = mapAccessRequest(reqRow);

      const benRow = db
        .prepare("SELECT * FROM beneficiaries WHERE id = ?")
        .get(req.beneficiary_id) as Row | undefined;
      const beneficiary = benRow ? mapBeneficiary(benRow) : null;

      const requestAssetIds = (
        db
          .prepare("SELECT asset_id FROM request_assets WHERE access_request_id = ?")
          .all(req.id) as Row[]
      ).map((r) => String(r.asset_id));

      const beneficiaryPermissions = (
        db
          .prepare("SELECT * FROM asset_permissions WHERE beneficiary_id = ?")
          .all(req.beneficiary_id) as Row[]
      ).map(mapAssetPermission);

      const evaluation = evaluateWaitingPeriodRelease({
        request: req,
        beneficiary,
        requestAssetIds,
        beneficiaryPermissions,
        grantDurationDays: durationDays,
      });

      if (!evaluation.allowed) {
        throw new Error(evaluation.reason);
      }

      const now = evaluation.data.grantedAt;
      let grantedCount = 0;

      for (const g of evaluation.data.grantsToIssue) {
        db.prepare(
          `INSERT OR IGNORE INTO access_grants (
            id, access_request_id, estate_id, beneficiary_id, asset_id,
            permission_level, status, granted_at, expires_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`
        ).run(
          crypto.randomUUID(),
          req.id,
          req.estate_id,
          req.beneficiary_id,
          g.asset_id,
          g.permission_level,
          now,
          evaluation.data.expiresAt,
          now,
          now
        );
        grantedCount += 1;
      }

      db.prepare(
        `UPDATE access_requests SET status = 'access_granted', access_granted_at = ?, updated_at = ? WHERE id = ?`
      ).run(now, now, req.id);
      db.prepare(`UPDATE estates SET status = 'access_released', updated_at = ? WHERE id = ?`).run(
        now,
        req.estate_id
      );
      db.prepare(
        `UPDATE legacy_messages SET status = 'released', updated_at = ?
         WHERE estate_id = ? AND beneficiary_id = ? AND status = 'sealed'`
      ).run(now, req.estate_id, req.beneficiary_id);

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
    input: Omit<VerificationEvidence, "id" | "created_at">
  ): Promise<VerificationEvidence> {
    const id = crypto.randomUUID();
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
    const existing = queryOne("SELECT * FROM access_grants WHERE id = ?", [id]);
    if (!existing) return;
    getLocalDb()
      .prepare(
        `UPDATE access_grants SET status = ?, revoked_at = ?, revoked_by = ?, updated_at = ? WHERE id = ?`
      )
      .run(
        patch.status ?? String(existing.status),
        patch.revoked_at !== undefined
          ? patch.revoked_at
          : (existing.revoked_at as string | null),
        patch.revoked_by !== undefined
          ? patch.revoked_by
          : (existing.revoked_by as string | null),
        nowIso(),
        id
      );
  },

  // ---- Notifications ----
  async listNotificationsByUser(userId: string): Promise<NotificationItem[]> {
    return queryAll(
      "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 60",
      [userId]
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
          delivery_channel, email_subject, email_preview, is_read, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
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
        now
      );
    return mapNotification(
      queryOne("SELECT * FROM notifications WHERE id = ?", [id])!
    );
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
  }): Promise<AuditLogEntry[]> {
    const limit = Math.min(200, filter.limit ?? 100);
    if (filter.estateId) {
      return queryAll(
        "SELECT * FROM audit_logs WHERE estate_id = ? ORDER BY created_at DESC LIMIT ?",
        [filter.estateId, limit]
      ).map(mapAuditLog);
    }
    if (filter.actorId) {
      return queryAll(
        "SELECT * FROM audit_logs WHERE actor_id = ? ORDER BY created_at DESC LIMIT ?",
        [filter.actorId, limit]
      ).map(mapAuditLog);
    }
    return queryAll("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?", [
      limit,
    ]).map(mapAuditLog);
  },
  async appendAuditLog(
    input: Omit<AuditLogEntry, "id" | "created_at">
  ): Promise<void> {
    getLocalDb()
      .prepare(
        `INSERT INTO audit_logs (
          id, estate_id, actor_id, actor_email, actor_role, action,
          resource_type, resource_id, status, metadata_json, ip_address, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        crypto.randomUUID(),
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
        nowIso()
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
    input: Omit<LegacyMessage, "id" | "created_at" | "updated_at">
  ): Promise<LegacyMessage> {
    const id = crypto.randomUUID();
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
    const existing = queryOne("SELECT * FROM misuse_reports WHERE id = ?", [id]);
    if (!existing) return null;
    getLocalDb()
      .prepare(
        `UPDATE misuse_reports SET status = ?, admin_notes = ?, resolved_by = ?, updated_at = ? WHERE id = ?`
      )
      .run(
        patch.status ?? String(existing.status),
        patch.admin_notes ?? String(existing.admin_notes),
        patch.resolved_by !== undefined
          ? patch.resolved_by
          : (existing.resolved_by as string | null),
        nowIso(),
        id
      );
    return mapMisuseReport(
      queryOne("SELECT * FROM misuse_reports WHERE id = ?", [id])!
    );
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
