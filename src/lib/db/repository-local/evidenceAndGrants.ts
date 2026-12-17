import crypto from "node:crypto";
import { getLocalDb } from "../local-db";
import { mapAccessGrant, mapVerificationEvidence } from "../mappers";
import type { AccessGrant, VerificationEvidence } from "@/types/database";
import { nowIso, queryAll, queryOne, updateWhere } from "./shared";

export const evidenceAndGrants = {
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
};
