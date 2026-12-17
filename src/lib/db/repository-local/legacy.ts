import crypto from "node:crypto";
import { getLocalDb } from "../local-db";
import { mapEmergencyCard, mapLegacyMessage } from "../mappers";
import type { EmergencyCard, LegacyMessage } from "@/types/database";
import { nowIso, queryAll, queryOne } from "./shared";

export const legacy = {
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
};
