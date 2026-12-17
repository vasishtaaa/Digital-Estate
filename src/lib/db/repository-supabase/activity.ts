import type { AuditPosition } from "../../api/audit-page";
import { mapAuditLog, mapNotification } from "../mappers";
import type { AuditLogEntry, NotificationItem } from "@/types/database";
import { admin, unwrap } from "./shared";

export const activity = {
  async countUnreadNotifications(userId: string) {
    const { count, error } = await admin().from("notifications")
      .select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_read", false);
    if (error) throw error;
    return count ?? 0;
  },
  async listNotificationsByUser(userId: string, limit = 50, cursor?: AuditPosition): Promise<NotificationItem[]> {
    let query = admin().from("notifications").select("*").eq("user_id", userId)
      .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(limit);
    if (cursor) {
      const { created_at, id } = cursor;
      query = query.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map(mapNotification);
  },
  async createNotification(
    input: Omit<NotificationItem, "id" | "is_read" | "read_at" | "created_at">
  ): Promise<NotificationItem> {
    const { data, error } = await admin()
      .from("notifications")
      .insert(input)
      .select("*")
      .single();
    return mapNotification(unwrap(data, error, "Failed to create notification"));
  },
  async claimFailedNotifications(before: string, now: string) {
    const { data, error } = await admin().rpc("claim_failed_notifications", { p_before: before, p_now: now });
    if (error) throw error;
    return ((data ?? []) as Record<string, unknown>[]).map(mapNotification);
  },
  async markEmailDelivered(id: string) {
    const { error } = await admin().from("notifications")
      .update({ delivery_channel: "email_provider", delivery_error: null }).eq("id", id);
    if (error) throw error;
  },
  async markNotificationRead(id: string, userId: string): Promise<void> {
    await admin()
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", userId);
  },
  async markAllNotificationsRead(userId: string): Promise<void> {
    await admin()
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("is_read", false);
  },

  async listAuditLogs(filter: {
    estateId?: string;
    actorId?: string;
    limit?: number;
    cursor?: AuditPosition;
  }): Promise<AuditLogEntry[]> {
    let q = admin()
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .limit(Math.min(200, filter.limit ?? 100));
    if (filter.estateId) q = q.eq("estate_id", filter.estateId);
    if (filter.actorId) q = q.eq("actor_id", filter.actorId);
    if (filter.cursor) {
      const { created_at, id } = filter.cursor;
      q = q.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`);
    }
    const { data, error } = await q;
    if (error) throw error;
    return (data ?? []).map(mapAuditLog);
  },
  async appendAuditLog(
    input: AuditLogEntry
  ): Promise<void> {
    const { error } = await admin().from("audit_logs").insert(input);
    if (error) throw error;
  },
};
