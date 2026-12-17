import crypto from "node:crypto";
import { getLocalDb, runInTransaction } from "../local-db";
import { mapCheckinHistory, mapCheckinSettings } from "../mappers";
import type { CheckinHistoryItem, CheckinConfiguration, CheckinSettings } from "@/types/database";
import { nowIso, queryAll, queryOne } from "./shared";

export const checkins = {
  // ---- Check-ins ----
  async getCheckinSettingsByEstate(estateId: string): Promise<CheckinSettings | null> {
    const r = queryOne("SELECT * FROM checkin_settings WHERE estate_id = ?", [estateId]);
    return r ? mapCheckinSettings(r) : null;
  },
  async listCheckinSettingsForSweep() {
    return queryAll("SELECT * FROM checkin_settings WHERE status IN ('active','overdue')").map(mapCheckinSettings);
  },
  async claimCheckin(current: CheckinSettings, next: CheckinSettings) {
    return runInTransaction((db) => {
      const result = db.prepare(`UPDATE checkin_settings SET status=?, grace_expires_at=?,
        reminder_sent_count=?, last_reminder_at=?, updated_at=?
        WHERE id=? AND status=? AND next_checkin_due_at=? AND reminder_sent_count=? AND updated_at=?
        AND EXISTS (SELECT 1 FROM estates WHERE id=checkin_settings.estate_id
          AND owner_id=checkin_settings.owner_id AND status IN ('active','checkin_overdue'))`)
        .run(next.status, next.grace_expires_at, next.reminder_sent_count, next.last_reminder_at ?? null,
          nowIso(), current.id, current.status, current.next_checkin_due_at, current.reminder_sent_count, current.updated_at);
      if (!result.changes) return false;
      if (current.status !== next.status) {
        db.prepare("UPDATE estates SET status=?, updated_at=? WHERE id=?")
          .run(next.status === "overdue" ? "checkin_overdue" : "verification_required", nowIso(), current.estate_id);
      }
      return true;
    });
  },
  async saveCheckinConfiguration(config: CheckinConfiguration): Promise<CheckinSettings> {
    const now = nowIso();
    const due = new Date(Date.now() + config.interval_days * 86400000).toISOString();
    const row = getLocalDb().prepare(`INSERT INTO checkin_settings
      (id, estate_id, owner_id, interval_days, interval_preset, grace_period_days, required_verifier_approvals, waiting_period_hours, next_checkin_due_at, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, coalesce(?, 'active'), ?, ?)
      ON CONFLICT(estate_id) DO UPDATE SET
        interval_days=excluded.interval_days,
        interval_preset=excluded.interval_preset,
        grace_period_days=excluded.grace_period_days,
        required_verifier_approvals=excluded.required_verifier_approvals,
        waiting_period_hours=excluded.waiting_period_hours,
        status=CASE WHEN checkin_settings.status IN ('active','paused') THEN coalesce(?, checkin_settings.status)
          ELSE checkin_settings.status END, updated_at=excluded.updated_at
      RETURNING *`).get(crypto.randomUUID(), config.estate_id, config.owner_id, config.interval_days,
        config.interval_preset, config.grace_period_days, config.required_verifier_approvals,
        config.waiting_period_hours, due, config.status ?? null, now, now, config.status ?? null);
    return mapCheckinSettings(row!);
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
            reminder_sent_count = ?, last_reminder_at = ?, status = ?, updated_at = ?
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
          input.last_reminder_at ?? null,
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
};
