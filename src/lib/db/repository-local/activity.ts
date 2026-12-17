import type { AuditPosition } from "../../api/audit-page";
import crypto from "node:crypto";
import { getLocalDb } from "../local-db";
import { mapAuditLog, mapNotification } from "../mappers";
import type { AuditLogEntry, NotificationItem } from "@/types/database";
import { type SqlParam, nowIso, queryAll, queryOne } from "./shared";

export const activity = {
  // ---- Notifications ----
  async countUnreadNotifications(userId: string) {
    return Number(queryOne("SELECT count(*) AS total FROM notifications WHERE user_id = ? AND is_read = 0", [userId])?.total);
  },
  async listNotificationsByUser(userId: string, limit = 50, cursor?: AuditPosition): Promise<NotificationItem[]> {
    const before = cursor ? " AND (created_at, id) < (?, ?)" : "";
    return queryAll(
      "SELECT * FROM notifications WHERE user_id = ?" + before + " ORDER BY created_at DESC, id DESC LIMIT ?",
      cursor ? [userId, cursor.created_at, cursor.id, limit] : [userId, limit]
    ).map(mapNotification);
  },
  async createNotification(
    input: Omit<NotificationItem, "id" | "is_read" | "read_at" | "created_at">
  ): Promise<NotificationItem> {
    const id = crypto.randomUUID();
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO notifications (
          id, user_id, estate_id, type, title, message, action_url,
          delivery_channel, email_subject, email_preview, delivery_error, is_read, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .run(
        id,
        input.user_id,
        input.estate_id,
        input.type,
        input.title,
        input.message,
        input.action_url,
        input.delivery_channel,
        input.email_subject,
        input.email_preview,
        input.delivery_error ?? null,
        now
      );
    return mapNotification(
      queryOne("SELECT * FROM notifications WHERE id = ?", [id])!
    );
  },
  async claimFailedNotifications(before: string, now: string) {
    return queryAll(`UPDATE notifications SET retry_count=retry_count+1,last_retry_at=?
      WHERE id IN (SELECT id FROM notifications WHERE delivery_channel='email_failed' AND retry_count<5
      AND (last_retry_at IS NULL OR last_retry_at<?)
      AND type IN ('missed_checkin','emergency_access_request','verification_approval','verification_rejection')
      ORDER BY created_at LIMIT 50) RETURNING *`, [now, before]).map(mapNotification);
  },
  async markEmailDelivered(id: string) {
    getLocalDb().prepare("UPDATE notifications SET delivery_channel='email_provider',delivery_error=NULL WHERE id=?").run(id);
  },
  async markNotificationRead(id: string, userId: string): Promise<void> {
    getLocalDb()
      .prepare(
        "UPDATE notifications SET is_read = 1, read_at = ? WHERE id = ? AND user_id = ?"
      )
      .run(nowIso(), id, userId);
  },
  async markAllNotificationsRead(userId: string): Promise<void> {
    getLocalDb()
      .prepare(
        "UPDATE notifications SET is_read = 1, read_at = ? WHERE user_id = ? AND is_read = 0"
      )
      .run(nowIso(), userId);
  },

  // ---- Audit Logs (append-only) ----
  async listAuditLogs(filter: {
    estateId?: string;
    actorId?: string;
    limit?: number;
    cursor?: AuditPosition;
  }): Promise<AuditLogEntry[]> {
    const limit = Math.min(200, filter.limit ?? 100);
    const clauses: string[] = [];
    const values: SqlParam[] = [];
    if (filter.estateId) { clauses.push("estate_id=?"); values.push(filter.estateId); }
    if (filter.actorId) { clauses.push("actor_id=?"); values.push(filter.actorId); }
    if (filter.cursor) {
      clauses.push("(created_at,id)<(?,?)");
      values.push(filter.cursor.created_at, filter.cursor.id);
    }
    const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
    return queryAll("SELECT * FROM audit_logs" + where + " ORDER BY created_at DESC,id DESC LIMIT ?", [...values,limit]).map(mapAuditLog);
  },
  async appendAuditLog(
    input: AuditLogEntry
  ): Promise<void> {
    getLocalDb()
      .prepare(
        `INSERT INTO audit_logs (
          id, estate_id, actor_id, actor_email, actor_role, action,
          resource_type, resource_id, status, metadata_json, ip_address, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.id,
        input.estate_id,
        input.actor_id,
        input.actor_email,
        input.actor_role,
        input.action,
        input.resource_type,
        input.resource_id,
        input.status,
        JSON.stringify(input.metadata_json ?? {}),
        input.ip_address,
        input.created_at
      );
  },
};
