import { getDbRepo } from "@/lib/db/repository";

const SENSITIVE_KEYS = new Set([
  "password",
  "newPassword",
  "token",
  "secret",
  "mfaSecret",
  "encryptionKey",
  "decryptedBody",
  "body",
]);

function sanitizeMetadata(input: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(key)) continue;
    clean[key] = value;
  }
  return clean;
}

export async function recordAuditEvent(params: {
  estateId?: string | null;
  actorId?: string | null;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId: string;
  status: "success" | "denied" | "error";
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    await getDbRepo().appendAuditLog({
      estate_id: params.estateId ?? null,
      actor_id: params.actorId ?? null,
      actor_email: params.actorEmail ?? "system",
      actor_role: params.actorRole ?? "system",
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId,
      status: params.status,
      metadata_json: sanitizeMetadata(params.metadata ?? {}),
      ip_address: params.ipAddress ?? null,
    });
  } catch (err) {
    console.error("[audit] Failed to persist audit entry:", err);
  }
}
