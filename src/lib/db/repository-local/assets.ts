import { encryptMetadata } from "../../security/asset-metadata";
import crypto from "node:crypto";
import { getLocalDb } from "../local-db";
import { mapAsset, mapAssetFile } from "../mappers";
import type { Asset, AssetFile } from "@/types/database";
import { type SqlParam, nowIso, queryAll, queryOne } from "./shared";

export const assets = {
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
};
