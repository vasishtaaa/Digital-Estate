import { getLocalDb } from "../local-db";

export type Row = Record<string, unknown>;
export type SqlParam = string | number | null;
export const nowIso = () => new Date().toISOString();

export function queryAll(sql: string, params: SqlParam[] = []): Row[] {
  return getLocalDb().prepare(sql).all(...params) as Row[];
}

export function queryOne(sql: string, params: SqlParam[] = []): Row | null {
  const row = getLocalDb().prepare(sql).get(...params) as Row | undefined;
  return row ?? null;
}

const writableColumns = {
  profiles: ["full_name", "preferred_name", "phone", "account_status", "email_verified", "failed_login_attempts", "locked_until"],
  estates: ["name", "description", "status", "storage_used_bytes"],
  beneficiaries: ["user_id", "status", "accepted_at", "revoked_at"],
  trusted_verifiers: ["user_id", "status", "accepted_at", "revoked_at"],
  access_requests: ["status", "approved_at", "waiting_period_ends_at", "access_granted_at", "cancelled_by_owner_at", "cancellation_reason"],
  access_grants: ["status", "revoked_at", "revoked_by"],
  misuse_reports: ["status", "admin_notes", "resolved_by"],
} as const;

export function updateWhere(
  table: keyof typeof writableColumns,
  id: string,
  patch: Record<string, SqlParam | boolean | undefined>,
  expectedStatus?: string
) {
  const assignments = ["updated_at = ?"];
  const values: SqlParam[] = [nowIso()];
  for (const column of writableColumns[table]) {
    const value = patch[column];
    if (value === undefined) continue;
    assignments.push(column + " = ?");
    values.push(typeof value === "boolean" ? Number(value) : value);
  }
  values.push(id);
  if (expectedStatus !== undefined) values.push(expectedStatus);
  const guard = expectedStatus === undefined ? "" : " AND status = ?";
  return queryOne(
    "UPDATE " + table + " SET " + assignments.join(", ") + " WHERE id = ?" + guard + " RETURNING *",
    values
  );
}

export interface LocalAuthCredentials {
  user_id: string;
  password_hash: string;
  password_salt: string;
  email_verification_token_hash: string | null;
  reset_token_hash: string | null;
  reset_token_expires_at: string | null;
}

export interface LocalSessionRecord {
  id: string;
  user_id: string;
  token_hash: string;
  user_agent: string;
  ip_address: string;
  mfa_verified: boolean;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}
