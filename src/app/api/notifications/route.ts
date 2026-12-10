import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonOk, parseBodyWithSchema, requireApiAuth } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { safeRelativePath } from "@/lib/safe-relative-path";

const markReadSchema = z.object({
  notificationId: z.uuid().optional(),
  markAll: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const notifications = await getDbRepo().listNotificationsByUser(auth.user.id);
  return jsonOk({
    notifications: notifications.map((item) => ({
      ...item,
      action_url: item.action_url?.includes("token=") ? null : safeRelativePath(item.action_url),
      email_preview: item.email_preview?.includes("token=") ? null : item.email_preview,
    })),
    unreadCount: notifications.filter((n) => !n.is_read).length,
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
