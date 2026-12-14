import { NextRequest } from "next/server";
import { z } from "zod";
import { auditCursor, auditPageParams } from "@/lib/api/audit-page";
import { jsonError, jsonOk, parseBodyWithSchema, requireApiAuth } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { safeRelativePath } from "@/lib/safe-relative-path";

const markReadSchema = z.object({
  notificationId: z.uuid().optional(),
  markAll: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const page = auditPageParams(req.nextUrl.searchParams);
  if (!page) return jsonError("Invalid notification cursor or limit.", 400);
  const repo = getDbRepo();
  const [rows, unreadCount] = await Promise.all([
    repo.listNotificationsByUser(auth.user.id, page.limit + 1, page.cursor),
    repo.countUnreadNotifications(auth.user.id),
  ]);
  const notifications = rows.slice(0, page.limit);
  return jsonOk({
    notifications: notifications.map((item) => ({
      id: item.id,
      title: item.title,
      message: item.message,
      type: item.type,
      created_at: item.created_at,
      is_read: item.is_read,
      delivery_channel: item.delivery_channel,
      action_url: item.action_url?.includes("token=") ? null : safeRelativePath(item.action_url),
      email_preview: item.email_preview?.includes("token=") ? null : item.email_preview,
    })),
    unreadCount,
    nextCursor: rows.length > page.limit ? auditCursor(notifications[page.limit - 1]) : null,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, markReadSchema);
  if (!parsed.ok) return parsed.response;

  const repo = getDbRepo();
  if (parsed.data.markAll) {
    await repo.markAllNotificationsRead(auth.user.id);
  } else if (parsed.data.notificationId) {
    await repo.markNotificationRead(parsed.data.notificationId, auth.user.id);
  }
  return jsonOk({ ok: true });
}
