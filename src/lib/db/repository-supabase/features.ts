import crypto from "node:crypto";
import { mapEstateFeatureRecord } from "../mappers";
import type { EstateFeatureRecord, EstateFeatureRecordType } from "@/types/database";
import { admin, unwrap } from "./shared";

export const features = {
  async listEstateFeatureRecords(
    estateId: string,
    recordType: EstateFeatureRecordType
  ): Promise<EstateFeatureRecord[]> {
    const { data, error } = await admin()
      .from("estate_feature_records")
      .select("*")
      .eq("estate_id", estateId)
      .eq("record_type", recordType)
      .order("created_at", { ascending: false });
    if (error) throw new Error(`Failed to load estate feature records: ${error.message}`);
    return (data ?? []).map(mapEstateFeatureRecord);
  },
  async getEstateFeatureRecord(
    estateId: string,
    recordType: EstateFeatureRecordType,
    recordKey: string
  ): Promise<EstateFeatureRecord | null> {
    const { data, error } = await admin()
      .from("estate_feature_records")
      .select("*")
      .eq("estate_id", estateId)
      .eq("record_type", recordType)
      .eq("record_key", recordKey)
      .maybeSingle();
    if (error) throw new Error(`Failed to load estate feature record: ${error.message}`);
    return data ? mapEstateFeatureRecord(data) : null;
  },
  async listEstateFeatureRecordsByKey(
    recordType: EstateFeatureRecordType,
    recordKey: string
  ): Promise<EstateFeatureRecord[]> {
    const { data, error } = await admin()
      .from("estate_feature_records")
      .select("*")
      .eq("record_type", recordType)
      .eq("record_key", recordKey)
      .order("created_at", { ascending: false });
    if (error) throw new Error(`Failed to load estate feature records: ${error.message}`);
    return (data ?? []).map(mapEstateFeatureRecord);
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
    const { data, error } = await admin()
      .from("estate_feature_records")
      .upsert(
        {
          id: existing?.id ?? crypto.randomUUID(),
          estate_id: input.estate_id,
          owner_id: input.owner_id,
          record_type: input.record_type,
          record_key: input.record_key,
          payload_json: input.payload,
        },
        { onConflict: "estate_id,record_type,record_key" }
      )
      .select("*")
      .single();
    return mapEstateFeatureRecord(
      unwrap(data, error, "Failed to save estate feature record")
    );
  },
  async deleteEstateFeatureRecord(
    estateId: string,
    recordType: EstateFeatureRecordType,
    recordKey: string
  ): Promise<void> {
    const { error } = await admin()
      .from("estate_feature_records")
      .delete()
      .eq("estate_id", estateId)
      .eq("record_type", recordType)
      .eq("record_key", recordKey);
    if (error) throw new Error(`Failed to delete estate feature record: ${error.message}`);
  },
};
