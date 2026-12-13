import crypto from "node:crypto";
import { getDbRepo } from "@/lib/db/repository";
import type { AuditLogEntry } from "@/types/database";

export const GENESIS_AUDIT_HASH = "0".repeat(64);

const SENSITIVE_KEYS = new Set([
  "password",
  "newPassword",
  "token",
  "secret",
  "mfaSecret",
  "encryptionKey",
  "decryptedBody",
  "body",
  "_chain",
]);

export interface AuditChainMetadata {
  prevHash: string;
  entryHash: string;
}

function sanitizeMetadata(input: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(key)) continue;
    clean[key] = value;
  }
  return clean;
}

function stableJsonStringify(obj: Record<string, unknown>): string {
  const sortedKeys = Object.keys(obj).sort();
  const normalized: Record<string, unknown> = {};
  for (const k of sortedKeys) {
    normalized[k] = obj[k];
  }
  return JSON.stringify(normalized);
}

export function computeAuditEntryHash(
  prevHash: string,
  entry: {
    estate_id: string | null;
    actor_id: string | null;
    actor_email: string;
    actor_role: string;
    action: string;
    resource_type: string;
    resource_id: string;
    status: "success" | "denied" | "error";
    metadata: Record<string, unknown>;
  }
): string {
  const payload = [
    prevHash,
    entry.estate_id ?? "",
    entry.actor_id ?? "",
    entry.actor_email,
    entry.actor_role,
    entry.action,
    entry.resource_type,
    entry.resource_id,
    entry.status,
    stableJsonStringify(sanitizeMetadata(entry.metadata)),
  ].join("|");

  return crypto.createHash("sha256").update(payload).digest("hex");
}

export function extractChainMetadata(
  metadataJson: Record<string, unknown>
): AuditChainMetadata | null {
  const raw = metadataJson._chain;
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.prevHash === "string" && typeof rec.entryHash === "string") {
    return { prevHash: rec.prevHash, entryHash: rec.entryHash };
  }
  return null;
}

export interface AuditChainVerificationResult {
  valid: boolean;
  totalEntries: number;
  chainedEntries: number;
  brokenAtId?: string;
  reason?: string;
}

/**
 * Verifies the cryptographic hash chain across a list of audit log entries.
 * Accepts entries in any order (sorts oldest-to-newest by created_at).
 */
export function verifyAuditLogChain(
  entries: ReadonlyArray<AuditLogEntry>,
  options: { strictLinks?: boolean } = {}
): AuditChainVerificationResult {
  const strictLinks = options.strictLinks ?? true;
  if (entries.length === 0) {
    return { valid: true, totalEntries: 0, chainedEntries: 0 };
  }

  const chronological = [...entries].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  let expectedPrevHash: string | null = null;
  let chainedEntries = 0;

  for (const entry of chronological) {
    const chain = extractChainMetadata(entry.metadata_json ?? {});
    if (!chain) {
      if (chainedEntries > 0) {
        return {
          valid: false,
          totalEntries: entries.length,
          chainedEntries,
          brokenAtId: entry.id,
          reason: "Unchained entry found after hash-chained entries.",
        };
      }
      continue;
    }

    chainedEntries += 1;
    if (strictLinks && expectedPrevHash !== null && chain.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        totalEntries: entries.length,
        chainedEntries,
        brokenAtId: entry.id,
        reason: "Audit log prevHash link mismatch (possible deletion or reordering).",
      };
    }

    const recomputed = computeAuditEntryHash(chain.prevHash, {
      estate_id: entry.estate_id,
      actor_id: entry.actor_id,
      actor_email: entry.actor_email,
      actor_role: entry.actor_role,
      action: entry.action,
      resource_type: entry.resource_type,
      resource_id: entry.resource_id,
      status: entry.status,
      metadata: entry.metadata_json ?? {},
    });

    if (recomputed !== chain.entryHash) {
      return {
        valid: false,
        totalEntries: entries.length,
        chainedEntries,
        brokenAtId: entry.id,
        reason: "Audit log entry hash mismatch (possible row tampering).",
      };
    }

    expectedPrevHash = chain.entryHash;
  }

  return {
    valid: true,
    totalEntries: entries.length,
    chainedEntries,
  };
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
    const repo = getDbRepo();
    const latest = await repo.listAuditLogs({
      estateId: params.estateId ?? undefined,
      limit: 1,
    });
    const latestChain = latest[0]
      ? extractChainMetadata(latest[0].metadata_json ?? {})
      : null;
    const prevHash = latestChain?.entryHash ?? GENESIS_AUDIT_HASH;

    const cleanMeta = sanitizeMetadata(params.metadata ?? {});
    const entryHash = computeAuditEntryHash(prevHash, {
      estate_id: params.estateId ?? null,
      actor_id: params.actorId ?? null,
      actor_email: params.actorEmail ?? "system",
      actor_role: params.actorRole ?? "system",
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId,
      status: params.status,
      metadata: cleanMeta,
    });

    await repo.appendAuditLog({
      estate_id: params.estateId ?? null,
      actor_id: params.actorId ?? null,
      actor_email: params.actorEmail ?? "system",
      actor_role: params.actorRole ?? "system",
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId,
      status: params.status,
      metadata_json: {
        ...cleanMeta,
        _chain: { prevHash, entryHash },
      },
      ip_address: params.ipAddress ?? null,
    });
  } catch (err) {
    console.error("[audit] Failed to persist audit entry:", err);
  }
}
