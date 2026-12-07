import { getDbRepo } from "@/lib/db/repository";

const sensitive = /pass|token|secret|key|authorization|cookie|otp|code|body/i;

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") return sanitizeMetadata(value as Record<string, unknown>);
  return value;
}

function sanitizeMetadata(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input)
    .filter(([name]) => !sensitive.test(name))
    .map(([name, value]) => [name, redact(value)]));
}

interface AuditEvent {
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
}

export async function recordAuditEventStrict(params: AuditEvent): Promise<void> {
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
  } catch {
    throw new Error("Audit unavailable. Try again later.");
  }
}

export async function recordAuditEvent(params: AuditEvent): Promise<void> {
  try {
    await recordAuditEventStrict(params);
  } catch {
    console.error("Audit write failed", { action: params.action, resourceType: params.resourceType, status: params.status });
  }
}
