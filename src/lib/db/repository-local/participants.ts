import { summaryOrder, type SummaryRows, type SummaryRow } from "../beneficiary-summary";
import { Forbidden } from "@/lib/errors";
import crypto from "node:crypto";
import { getLocalDb, runInTransaction } from "../local-db";
import { mapAssetPermission, mapBeneficiary, mapInvitation, mapVerifier } from "../mappers";
import type { AssetPermission, Beneficiary, Invitation, TrustedVerifier } from "@/types/database";
import { nowIso, queryAll, queryOne, updateWhere } from "./shared";

export const participants = {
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
};
