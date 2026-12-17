import { mapEmergencyCard, mapLegacyMessage } from "../mappers";
import type { EmergencyCard, LegacyMessage } from "@/types/database";
import { admin, unwrap } from "./shared";

export const legacy = {
  async listLegacyMessagesByEstate(estateId: string): Promise<LegacyMessage[]> {
    const { data } = await admin()
      .from("legacy_messages")
      .select("*")
      .eq("estate_id", estateId)
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapLegacyMessage);
  },
  async listLegacyMessagesForBeneficiary(
    beneficiaryId: string
  ): Promise<LegacyMessage[]> {
    const { data } = await admin()
      .from("legacy_messages")
      .select("*")
      .eq("beneficiary_id", beneficiaryId)
      .eq("status", "released")
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapLegacyMessage);
  },
  async getLegacyMessageById(id: string): Promise<LegacyMessage | null> {
    const { data, error } = await admin()
      .from("legacy_messages")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? mapLegacyMessage(data) : null;
  },
  async createLegacyMessage(
    input: Omit<LegacyMessage, "id" | "created_at" | "updated_at"> & { id?: string }
  ): Promise<LegacyMessage> {
    const { data, error } = await admin()
      .from("legacy_messages")
      .insert(input)
      .select("*")
      .single();
    return mapLegacyMessage(unwrap(data, error, "Failed to create legacy message"));
  },
  async updateLegacyMessageStatus(
    id: string,
    status: LegacyMessage["status"]
  ): Promise<LegacyMessage | null> {
    const { data } = await admin()
      .from("legacy_messages")
      .update({ status })
      .eq("id", id)
      .select("*")
      .maybeSingle();
    return data ? mapLegacyMessage(data) : null;
  },
  async deleteLegacyMessage(id: string): Promise<void> {
    const { error } = await admin().from("legacy_messages").delete().eq("id", id);
    if (error) throw error;
  },

  async getEmergencyCardByEstate(estateId: string): Promise<EmergencyCard | null> {
    const { data } = await admin()
      .from("emergency_cards")
      .select("*")
      .eq("estate_id", estateId)
      .maybeSingle();
    return data ? mapEmergencyCard(data) : null;
  },
  async getEmergencyCardByToken(token: string): Promise<EmergencyCard | null> {
    const { data } = await admin()
      .from("emergency_cards")
      .select("*")
      .eq("public_token", token)
      .maybeSingle();
    return data ? mapEmergencyCard(data) : null;
  },
  async upsertEmergencyCard(
    input: Omit<EmergencyCard, "id" | "created_at" | "updated_at">
  ): Promise<EmergencyCard> {
    const { data, error } = await admin()
      .from("emergency_cards")
      .upsert(input, { onConflict: "estate_id" })
      .select("*")
      .single();
    return mapEmergencyCard(unwrap(data, error, "Failed to save emergency card"));
  },
};
