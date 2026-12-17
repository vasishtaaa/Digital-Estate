import crypto from "node:crypto";
import { getLocalDb } from "../local-db";
import { mapEstateFeatureRecord } from "../mappers";
import type { EstateFeatureRecord, EstateFeatureRecordType } from "@/types/database";
import { nowIso, queryAll, queryOne } from "./shared";

export const features = {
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
};
