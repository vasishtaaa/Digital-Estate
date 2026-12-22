import { encryptMetadata, decryptMetadata, metadataFields } from "@/lib/security/asset-metadata";
import { createHash, createHmac, hkdfSync, randomUUID, timingSafeEqual } from "node:crypto";
import { getStorageBuckets, isSupabaseConfigured } from "@/lib/config";
import { DatabaseSync } from "node:sqlite";
import { getLocalDb, resolveSqliteDbPath } from "@/lib/db/local-db";
import { decryptBuffer, decryptText, encryptBuffer, encryptText, packMfaSecret, unpackMfaSecret } from "@/lib/security/crypto";
import { getActiveKeyId, readVaultKeys } from "@/lib/security/env-validation";
import { getEncryptedBlob, putEncryptedBlob } from "@/lib/storage/private-storage";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { auditIntegrity } from "@/lib/services/audit";
import { mapAuditLog } from "@/lib/db/mappers";

type Row = Record<string, string | null> & { id: string };
const columns = {
  audit_logs: "id,estate_id,actor_id,actor_email,actor_role,action,resource_type,resource_id,status,metadata_json,ip_address,created_at",
  assets: "id,estate_id,description,institution_name,masked_reference,metadata_encrypted,updated_at",
  asset_files: "id,estate_id,asset_id,storage_bucket,storage_path,encryption_iv,encryption_auth_tag,encryption_key_id,sha256_checksum",
  verification_evidence: "id,estate_id,access_request_id,storage_bucket,storage_path,encryption_iv,encryption_auth_tag,encryption_key_id,sha256_checksum",
  legacy_messages: "id,estate_id,encrypted_body,body_iv,body_auth_tag,body_key_id,attachment_storage_path,attachment_iv,attachment_auth_tag,attachment_key_id",
  profiles: "id,mfa_secret_encrypted,mfa_pending_secret_encrypted",
};
type Table = keyof typeof columns;

// Read fixed-size pages and update only when the previously read encryption fields still match.
async function page(table: Table, after: string | undefined, reader?: DatabaseSync): Promise<Row[]> {
  if (isSupabaseConfigured()) {
    let query = createSupabaseAdminClient().from(table).select(columns[table]).order("id").limit(100);
    if (after) query = query.gt("id", after);
    const { data, error } = await query;
    if (error) throw error;
    return data as unknown as Row[];
  }
  return (reader ?? getLocalDb()).prepare(`SELECT ${columns[table]} FROM ${table} WHERE id>? ORDER BY id LIMIT 100`)
    .all(after ?? "") as Row[];
}

async function save(table: Table, row: Row, patch: Record<string, string>) {
  const keys = Object.keys(patch);
  const guards = Object.keys(row).filter(k => k !== "encrypted_body" && !metadataFields.some(field => field === k));
  if (isSupabaseConfigured()) {
    let query = createSupabaseAdminClient().from(table).update(patch);
    for (const key of guards) query = row[key] === null ? query.is(key, null) : query.eq(key, row[key]);
    const { data, error } = await query.select("id").maybeSingle();
    if (error) throw error;
    if (data) return;
  } else {
    const result = getLocalDb().prepare(`UPDATE ${table} SET ${keys.map(k => k + "=?").join(",")}
      WHERE ${guards.map(k => k + " IS ?").join(" AND ")}`).run(...Object.values(patch), ...guards.map(k => row[k]));
    if (result.changes === 1) return;
  }
  throw new Error("The record changed during rotation. Retry with writers paused.");
}

function equalHex(actualHex: string, expected: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(expected)) return false;
  return timingSafeEqual(Buffer.from(actualHex, "hex"), Buffer.from(expected, "hex"));
}

function checksumMatches(plaintext: Buffer, stored: string, keyId: string, allowLegacySha256: boolean): boolean {
  const configured = readVaultKeys().get(keyId);
  const master = configured
    ? Buffer.from(configured, "hex")
    : createHash("sha256").update(`digitalestate-dev-key:${process.cwd()}`).digest();
  const checksumKey = Buffer.from(hkdfSync(
    "sha256",
    master,
    Buffer.from("DigitalEstate-HKDF-Salt-v1", "utf8"),
    Buffer.from("digitalestate:checksum", "utf8"),
    32
  ));
  const hmac = createHmac("sha256", checksumKey).update(plaintext).digest("hex");
  if (equalHex(hmac, stored)) return true;
  if (allowLegacySha256) {
    const sha256 = createHash("sha256").update(plaintext).digest("hex");
    return equalHex(sha256, stored);
  }
  return false;
}

async function rotateRow(table: Table, row: Row, verifyOnly: boolean) {
  if (table === "audit_logs") {
    const metadata = typeof row.metadata_json === "string" ? JSON.parse(row.metadata_json) : row.metadata_json;
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new Error("Invalid audit metadata.");
    const status = auditIntegrity(mapAuditLog(row));
    if (status !== "verified") throw new Error("Historical audit verification failed.");
    return false;
  }
  const active = getActiveKeyId();
  const patch: Record<string, string> = {};
  if (table === "assets") {
    if (!row.metadata_encrypted) return false;
    const activePrefix = "enc:v1:" + Buffer.from(active).toString("base64url") + ".";
    for (const field of metadataFields) {
      const plain = decryptMetadata(row.estate_id!, row.id, field, row[field]!);
      if (!verifyOnly && !row[field]!.startsWith(activePrefix)) Object.assign(patch, encryptMetadata(row.estate_id!, row.id, { [field]: plain }));
    }
  } else if (table === "profiles") {
    for (const column of ["mfa_secret_encrypted", "mfa_pending_secret_encrypted"]) {
      const packed = row[column];
      if (!packed) continue;
      const secret = unpackMfaSecret(packed, row.id);
      if (!verifyOnly && packed.split(".")[3] !== Buffer.from(active).toString("base64url")) patch[column] = packMfaSecret(secret, row.id);
    }
  } else {
    const legacy = table === "legacy_messages";
    if (legacy && (verifyOnly || row.body_key_id !== active || !row.body_iv?.startsWith("r1:"))) {
      const context = "legacy:" + row.estate_id;
      const plain = decryptText(row.encrypted_body!, row.body_iv!, row.body_auth_tag!, context, row.body_key_id!, row.id);
      if (!verifyOnly) {
        const enc = encryptText(plain, context, row.id);
        Object.assign(patch, { encrypted_body: enc.ciphertextBase64, body_iv: enc.iv, body_auth_tag: enc.authTag, body_key_id: enc.keyId });
      }
    }
    const path = legacy ? "attachment_storage_path" : "storage_path";
    const prefix = legacy ? "attachment_" : "encryption_";
    const oldPath = row[path];
    const iv = row[prefix + "iv"];
    const key = row[prefix + "key_id"];
    if (!oldPath && (!legacy || key || iv || row[prefix + "auth_tag"])) throw new Error("Missing encrypted blob path.");
    if (oldPath && (verifyOnly || key !== active || !iv?.startsWith("r1:"))) {
      const bucket = legacy ? getStorageBuckets().legacy : row.storage_bucket!;
      const context = legacy ? "legacy-file:" + row.estate_id : table === "asset_files"
        ? `vault:${row.estate_id}:${row.asset_id}` : `evidence:${row.estate_id}:${row.access_request_id}`;
      const old = await getEncryptedBlob(bucket, oldPath);
      const plain = decryptBuffer(old, iv!, row[prefix + "auth_tag"]!, context, key!, row.id);
      let enc;
      try {
        // Bound (r1:) records always store HMAC-SHA256; pre-rotation unbound records may store raw SHA-256.
        if (!legacy && row.sha256_checksum != null && !checksumMatches(plain, row.sha256_checksum, key!, !iv!.startsWith("r1:"))) {
          throw new Error("Encrypted file checksum mismatch.");
        }
        if (verifyOnly) return false;
        enc = encryptBuffer(plain, context, row.id);
      } finally {
        plain.fill(0);
      }
      const nextPath = `${row.estate_id}/${row.id}/${randomUUID()}.enc`;
      await putEncryptedBlob(bucket, nextPath, enc.ciphertext);
      patch[path] = nextPath;
      patch[prefix + "iv"] = enc.iv;
      patch[prefix + "auth_tag"] = enc.authTag;
      patch[prefix + "key_id"] = enc.keyId;
      if (!legacy) patch.sha256_checksum = enc.checksum;
    }
  }
  if (verifyOnly || !Object.keys(patch).length) return false;
  await save(table, row, patch);
  return true;
}

async function scan(verifyOnly: boolean, reader?: DatabaseSync) {
  if (!process.env.VAULT_ENCRYPTION_KEYS) {
    throw new Error("Configure the full key ring before rotation.");
  }
  readVaultKeys();
  let changed = 0;
  const hash = createHash("sha256").update("DigitalEstate/recovery/v1");
  let records = 0;
  let signed = 0;
  for (const table of Object.keys(columns) as Table[]) {
    if (!verifyOnly && table === "audit_logs") continue;
    let cursor: string | undefined;
    for (;;) {
      const rows = await page(table, cursor, reader);
      if (!rows.length) break;
      for (const row of rows) {
        if (await rotateRow(table, row, verifyOnly)) changed++;
        if (verifyOnly) {
          if (table === "audit_logs") signed++;
          else if (table === "profiles" ? row.mfa_secret_encrypted || row.mfa_pending_secret_encrypted :
            table !== "assets" || row.metadata_encrypted) records++;
          hash.update(JSON.stringify([table, columns[table].split(",").map(key => row[key])]));
        }
      }
      cursor = rows[rows.length - 1].id;
    }
  }
  if (verifyOnly && !records) throw new Error("Recovery contains no encrypted records.");
  return { changed, records, signed, digest: hash.digest("hex") };
}

export async function verifyRecovery(expectedDigest?: string, options?: { requireAudit?: boolean }) {
  // The ordinary SQLite connection runs migrations and creates missing databases.
  const reader = isSupabaseConfigured() ? undefined : new DatabaseSync(resolveSqliteDbPath(), { readOnly: true });
  try {
    const { records, signed, digest } = await scan(true, reader);
    if (options?.requireAudit && signed === 0) throw new Error("Recovery contains no signed audit records.");
    if (expectedDigest !== undefined && expectedDigest !== digest) throw new Error("Recovery inventory mismatch.");
    return { records, signed, digest };
  } finally {
    reader?.close();
  }
}

export async function rotateKeys() {
  // Operators must pause writers across both passes. Row guards still apply on save.
  await verifyRecovery();
  return (await scan(false)).changed;
}
