import { getLocalDb, runInTransaction } from "../local-db";
import { mapProfile } from "../mappers";
import type { Profile } from "@/types/database";
import { type SqlParam, nowIso, queryAll, queryOne, updateWhere, type LocalAuthCredentials, type LocalSessionRecord } from "./shared";

export const profiles = {
  // ---- Profiles & Local Auth ----
  async stageMfa(id: string, secret: string) {
    return !!getLocalDb().prepare("UPDATE profiles SET mfa_pending_secret_encrypted=? WHERE id=? AND mfa_enabled=0")
      .run(secret, id).changes;
  },
  async consumeMfaStep(id: string, secret: string, step: number, action: "enable" | "login" | "disable") {
    const enabling = action === "enable";
    const column = enabling ? "mfa_pending_secret_encrypted" : "mfa_secret_encrypted";
    return !!getLocalDb().prepare(`UPDATE profiles SET mfa_last_used_step=?, mfa_enabled=?,
      mfa_secret_encrypted=?, mfa_pending_secret_encrypted=NULL, failed_login_attempts=0, locked_until=NULL
      WHERE id=? AND mfa_enabled=? AND ${column}=? AND (mfa_last_used_step IS NULL OR mfa_last_used_step < ?)`)
      .run(step, action === "disable" ? 0 : 1, action === "disable" ? null : secret,
        id, enabling ? 0 : 1, secret, step).changes;
  },
  async revokeOtherSessions(id: string, current: string) {
    getLocalDb().prepare("UPDATE local_sessions SET revoked_at=? WHERE user_id=? AND id<>? AND revoked_at IS NULL")
      .run(nowIso(), id, current);
  },
  async getProfileById(id: string): Promise<Profile | null> {
    const r = queryOne("SELECT * FROM profiles WHERE id = ?", [id]);
    return r ? mapProfile(r) : null;
  },
  async getProfileByEmail(email: string): Promise<Profile | null> {
    const r = queryOne("SELECT * FROM profiles WHERE LOWER(email) = LOWER(?)", [email]);
    return r ? mapProfile(r) : null;
  },
  async listProfiles(): Promise<Profile[]> {
    return queryAll("SELECT * FROM profiles ORDER BY created_at DESC").map(mapProfile);
  },
  async createProfile(input: {
    id: string;
    email: string;
    full_name: string;
    preferred_name?: string | null;
    phone?: string | null;
    platform_role?: "user" | "admin";
    email_verified?: boolean;
    is_demo_account?: boolean;
  }): Promise<Profile> {
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO profiles (
          id, email, full_name, preferred_name, phone, platform_role, account_status,
          email_verified, mfa_enabled, is_demo_account, failed_login_attempts, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, 0, ?, 0, ?, ?)`
      )
      .run(
        input.id,
        input.email.toLowerCase(),
        input.full_name,
        input.preferred_name ?? null,
        input.phone ?? null,
        input.platform_role ?? "user",
        input.email_verified ? 1 : 0,
        input.is_demo_account ? 1 : 0,
        now,
        now
      );
    return (await this.getProfileById(input.id))!;
  },
  async updateProfile(
    id: string,
    patch: Partial<{
      full_name: string;
      preferred_name: string | null;
      phone: string | null;
      account_status: "active" | "suspended" | "locked";
      email_verified: boolean;
      failed_login_attempts: number;
      locked_until: string | null;
    }>
  ): Promise<Profile | null> {
    const row = updateWhere("profiles", id, patch);
    return row ? mapProfile(row) : null;
  },

  async createLocalCredentials(input: {
    userId: string;
    passwordHash: string;
    passwordSalt: string;
    emailVerificationTokenHash: string | null;
  }): Promise<void> {
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO local_auth_credentials (
          user_id, password_hash, password_salt, email_verification_token_hash, email_verification_expires_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.userId,
        input.passwordHash,
        input.passwordSalt,
        input.emailVerificationTokenHash,
        input.emailVerificationTokenHash ? new Date(Date.now() + 86400000).toISOString() : null,
        now,
        now
      );
  },
  async getLocalCredentials(userId: string): Promise<LocalAuthCredentials | null> {
    const r = queryOne("SELECT * FROM local_auth_credentials WHERE user_id = ?", [userId]);
    if (!r) return null;
    return {
      user_id: String(r.user_id),
      password_hash: String(r.password_hash),
      password_salt: String(r.password_salt),
      email_verification_token_hash:
        r.email_verification_token_hash == null
          ? null
          : String(r.email_verification_token_hash),
      reset_token_hash: r.reset_token_hash == null ? null : String(r.reset_token_hash),
      reset_token_expires_at:
        r.reset_token_expires_at == null ? null : String(r.reset_token_expires_at),
    };
  },
  consumeVerificationToken(hash: string): boolean {
    return runInTransaction(db => {
      const now = nowIso();
      const row = db.prepare(`UPDATE local_auth_credentials SET email_verification_token_hash=NULL,
        email_verification_expires_at=NULL, updated_at=? WHERE email_verification_token_hash=?
        AND email_verification_expires_at>? RETURNING user_id`).get(now, hash, now);
      if (!row) return false;
      db.prepare("UPDATE profiles SET email_verified=1,updated_at=? WHERE id=?").run(now, row.user_id);
      return true;
    });
  },
  async findCredentialsByResetTokenHash(hash: string): Promise<LocalAuthCredentials | null> {
    const r = queryOne("SELECT * FROM local_auth_credentials WHERE reset_token_hash = ?", [
      hash,
    ]);
    if (!r) return null;
    return this.getLocalCredentials(String(r.user_id));
  },
  upgradePasswordHash(userId: string, previous: string, next: { hash: string; salt: string }) {
    return getLocalDb().prepare("UPDATE local_auth_credentials SET password_hash=?, password_salt=?, updated_at=? WHERE user_id=? AND password_hash=?")
      .run(next.hash, next.salt, nowIso(), userId, previous).changes === 1;
  },
  async updateLocalCredentials(
    userId: string,
    patch: Partial<{
      password_hash: string;
      password_salt: string;
      reset_token_hash: string | null;
      reset_token_expires_at: string | null;
    }>
  ): Promise<void> {
    const assignments = ["updated_at=?"];
    const values: SqlParam[] = [nowIso()];
    for (const key of ["password_hash", "password_salt", "reset_token_hash", "reset_token_expires_at"] as const) {
      if (patch[key] === undefined) continue;
      assignments.push(key + "=?");
      values.push(patch[key]);
    }
    getLocalDb().prepare("UPDATE local_auth_credentials SET " + assignments.join(",") + " WHERE user_id=?").run(...values,userId);
  },

  async createLocalSession(input: {
    id: string;
    userId: string;
    tokenHash: string;
    userAgent: string;
    ipAddress: string;
    mfaVerified: boolean;
    expiresAt: string;
  }): Promise<void> {
    getLocalDb()
      .prepare(
        `INSERT INTO local_sessions (
          id, user_id, token_hash, user_agent, ip_address, mfa_verified, expires_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.id,
        input.userId,
        input.tokenHash,
        input.userAgent.slice(0, 200),
        input.ipAddress.slice(0, 80),
        input.mfaVerified ? 1 : 0,
        input.expiresAt,
        nowIso()
      );
  },
  touchActiveSession(id: string) {
    const now = Date.now();
    return getLocalDb().prepare(`UPDATE local_sessions SET last_seen_at=?
      WHERE id=? AND revoked_at IS NULL AND expires_at>? AND COALESCE(last_seen_at, created_at)>?`)
      .run(new Date(now).toISOString(), id, new Date(now).toISOString(), new Date(now - 86400000).toISOString()).changes === 1;
  },
  setSessionMfa(id: string, verified: boolean) {
    getLocalDb().prepare("UPDATE local_sessions SET mfa_verified=? WHERE id=? AND revoked_at IS NULL").run(verified ? 1 : 0, id);
  },
  async getLocalSessionById(id: string): Promise<LocalSessionRecord | null> {
    const r = queryOne("SELECT * FROM local_sessions WHERE id = ?", [id]);
    if (!r) return null;
    return {
      id: String(r.id),
      user_id: String(r.user_id),
      token_hash: String(r.token_hash),
      user_agent: String(r.user_agent),
      ip_address: String(r.ip_address),
      mfa_verified: r.mfa_verified === 1,
      expires_at: String(r.expires_at),
      revoked_at: r.revoked_at == null ? null : String(r.revoked_at),
      created_at: String(r.created_at),
    };
  },
  async listLocalSessionsByUser(userId: string): Promise<LocalSessionRecord[]> {
    return queryAll(
      "SELECT * FROM local_sessions WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC",
      [userId]
    ).map((r) => ({
      id: String(r.id),
      user_id: String(r.user_id),
      token_hash: String(r.token_hash),
      user_agent: String(r.user_agent),
      ip_address: String(r.ip_address),
      mfa_verified: r.mfa_verified === 1,
      expires_at: String(r.expires_at),
      revoked_at: r.revoked_at == null ? null : String(r.revoked_at),
      created_at: String(r.created_at),
    }));
  },
  async revokeLocalSession(sessionId: string): Promise<void> {
    getLocalDb()
      .prepare("UPDATE local_sessions SET revoked_at = ? WHERE id = ?")
      .run(nowIso(), sessionId);
  },
  async revokeAllLocalSessionsForUser(userId: string): Promise<void> {
    getLocalDb()
      .prepare(
        "UPDATE local_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL"
      )
      .run(nowIso(), userId);
  },
};
