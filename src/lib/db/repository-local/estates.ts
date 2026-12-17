import crypto from "node:crypto";
import { getLocalDb } from "../local-db";
import { mapEstate } from "../mappers";
import type { Estate } from "@/types/database";
import { nowIso, queryAll, queryOne, updateWhere } from "./shared";

export const estates = {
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
};
