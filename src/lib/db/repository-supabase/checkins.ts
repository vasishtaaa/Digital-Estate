import { mapCheckinHistory, mapCheckinSettings } from "../mappers";
import type { CheckinHistoryItem, CheckinConfiguration, CheckinSettings } from "@/types/database";
import { admin, unwrap } from "./shared";

export const checkins = {
  async getCheckinSettingsByEstate(estateId: string): Promise<CheckinSettings | null> {
    const { data } = await admin()
      .from("checkin_settings")
      .select("*")
      .eq("estate_id", estateId)
      .maybeSingle();
    return data ? mapCheckinSettings(data) : null;
  },
  async listCheckinSettingsForSweep() {
    const rows: CheckinSettings[] = [];
    for (;;) {
      let query = admin().from("checkin_settings").select("*").in("status", ["active", "overdue"])
        .order("id").limit(500);
      if (rows.length) query = query.gt("id", rows[rows.length - 1].id);
      const { data, error } = await query;
      if (error) throw error;
      if (!data?.length) return rows;
      rows.push(...data.map(mapCheckinSettings));
    }
  },
  async claimCheckin(current: CheckinSettings, next: CheckinSettings) {
    const { data, error } = await admin().rpc("claim_checkin", {
      p_id: current.id, p_status: current.status, p_version: current.updated_at,
      p_due: current.next_checkin_due_at, p_count: current.reminder_sent_count,
      p_next: next.status, p_grace: next.grace_expires_at, p_last: next.last_reminder_at ?? null,
    });
    if (error) throw error;
    return data === true;
  },
  async saveCheckinConfiguration(config: CheckinConfiguration): Promise<CheckinSettings> {
    const { data, error } = await admin().rpc("save_checkin_configuration", { config });
    return mapCheckinSettings(unwrap(data, error, "Failed to save check-in configuration"));
  },
  async upsertCheckinSettings(
    input: Omit<CheckinSettings, "id" | "created_at" | "updated_at">
  ): Promise<CheckinSettings> {
    const { data, error } = await admin()
      .from("checkin_settings")
      .upsert(input, { onConflict: "estate_id" })
      .select("*")
      .single();
    return mapCheckinSettings(unwrap(data, error, "Failed to update check-in settings"));
  },
  async listCheckinHistoryByEstate(estateId: string): Promise<CheckinHistoryItem[]> {
    const { data } = await admin()
      .from("checkin_history")
      .select("*")
      .eq("estate_id", estateId)
      .order("created_at", { ascending: false })
      .limit(50);
    return (data ?? []).map(mapCheckinHistory);
  },
  async createCheckinHistory(
    input: Omit<CheckinHistoryItem, "id" | "created_at">
  ): Promise<void> {
    await admin().from("checkin_history").insert(input);
  },
};
