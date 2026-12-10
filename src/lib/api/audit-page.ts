import { z } from "zod";
const position = z.object({ id: z.uuid(), created_at: z.iso.datetime({ offset: true }) });
export type AuditPosition = z.infer<typeof position>;

export function auditCursor(row: AuditPosition) {
  return Buffer.from(JSON.stringify({ id: row.id, created_at: row.created_at })).toString("base64url");
}

export function auditPageParams(params: URLSearchParams) {
  const limit = Number(params.get("limit") ?? 50);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) return null;
  const raw = params.get("cursor");
  if (raw === null) return { limit, cursor: undefined };
  if (raw.length > 256) return null;
  try {
    const cursor = position.parse(JSON.parse(Buffer.from(raw, "base64url").toString()));
    return { limit, cursor };
  } catch { return null; }
}
