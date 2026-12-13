import { randomUUID } from "node:crypto";
import { auditSignature } from "@/lib/security/crypto";
import { getActiveKeyId } from "@/lib/security/env-validation";
import type { AuditLogEntry } from "@/types/database";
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

// Sign each event independently so concurrent writers and partial pages need no shared head.
function signature(entry: AuditLogEntry, keyId: string) {
  const metadata = { ...entry.metadata_json };
  delete metadata._signature;
  const payload = JSON.stringify([
    entry.id, Date.parse(entry.created_at), entry.estate_id, entry.actor_id, entry.actor_email,
    entry.actor_role, entry.action, entry.resource_type, entry.resource_id, entry.status,
    entry.ip_address, metadata,
  ], (_, value) => {
    // JSONB can reorder object keys at every depth.
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
  return auditSignature(payload, keyId);
}

export function auditIntegrity(entry: AuditLogEntry) {
  const tag = entry.metadata_json._signature;
  if (tag === undefined) return "unsigned";
  if (!tag || typeof tag !== "object" || !("keyId" in tag) || typeof tag.keyId !== "string" ||
      !("digest" in tag)) return "invalid";
  try {
    return signature(entry, tag.keyId) === tag.digest ? "verified" : "invalid";
  } catch {
    return "unavailable";
  }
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
    const entry: AuditLogEntry = {
      id: randomUUID(),
      created_at: new Date().toISOString(),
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
    };
    const keyId = getActiveKeyId();
    entry.metadata_json._signature = { keyId, digest: signature(entry, keyId) };
    await getDbRepo().appendAuditLog(entry);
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
