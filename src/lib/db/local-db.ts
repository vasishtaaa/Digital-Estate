import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SQLITE_DDL, BENEFICIARY_SUMMARY_DDL, NOTIFICATION_DDL, STORAGE_ACCOUNTING_DDL } from "./sqlite-schema";

const globalForSqlite = globalThis as unknown as {
  __digitalEstateSqlite?: DatabaseSync;
  __digitalEstateDbPath?: string;
};

export function resolveSqliteDbPath(): string {
  if (process.env.DIGITALESTATE_DB_PATH) {
    return process.env.DIGITALESTATE_DB_PATH;
  }
  return path.join(process.cwd(), ".digitalestate", "digitalestate.db");
}

export function getLocalDb(): DatabaseSync {
  const targetPath = resolveSqliteDbPath();
  if (
    globalForSqlite.__digitalEstateSqlite &&
    globalForSqlite.__digitalEstateDbPath === targetPath
  ) {
    return globalForSqlite.__digitalEstateSqlite;
  }

  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  db.exec(SQLITE_DDL);
  if (!db.prepare("PRAGMA table_info(notifications)").all().some((c) => c.name === "retry_count")) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec("ALTER TABLE notifications RENAME TO old_notifications");
      db.exec(NOTIFICATION_DDL);
      db.exec(`INSERT INTO notifications (id,user_id,estate_id,type,title,message,action_url,
        delivery_channel,email_subject,email_preview,is_read,read_at,created_at)
        SELECT id,user_id,estate_id,type,title,message,action_url,delivery_channel,email_subject,
        email_preview,is_read,read_at,created_at FROM old_notifications;
        UPDATE notifications SET action_url=NULL,email_preview='[link redacted]'
          WHERE action_url LIKE '%token=%' OR email_preview LIKE '%token=%';
        DROP TABLE old_notifications; COMMIT;`);
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  if (!db.prepare("PRAGMA table_info(local_sessions)").all().some((c) => c.name === "last_seen_at")) {
    db.exec("ALTER TABLE local_sessions ADD COLUMN last_seen_at TEXT");
  }
  if (!db.prepare("PRAGMA table_info(assets)").all().some(c => c.name === "metadata_encrypted")) {
    db.exec("ALTER TABLE assets ADD COLUMN metadata_encrypted INTEGER NOT NULL DEFAULT 0 CHECK (metadata_encrypted IN (0,1))");
  }
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='evidence_insert_guard'").get()) {
    db.exec("BEGIN IMMEDIATE");
    try { db.exec(STORAGE_ACCOUNTING_DDL); db.exec("COMMIT"); }
    catch (error) { db.exec("ROLLBACK"); throw error; }
  }
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='estates_one_primary'").get()) {
    db.exec("BEGIN IMMEDIATE");
    try {
      if (!db.prepare("PRAGMA table_info(estates)").all().some(c => c.name === "is_primary")) {
        db.exec("ALTER TABLE estates ADD COLUMN is_primary INTEGER NOT NULL DEFAULT 0 CHECK(is_primary IN (0,1))");
      }
      db.exec(`UPDATE estates SET is_primary=1 WHERE id IN
        (SELECT id FROM (SELECT id,row_number() OVER(PARTITION BY owner_id ORDER BY created_at,id) AS pos FROM estates) WHERE pos=1);
        CREATE UNIQUE INDEX IF NOT EXISTS estates_one_primary ON estates(owner_id) WHERE is_primary=1;
        COMMIT;`);
    } catch (error) { db.exec("ROLLBACK"); throw error; }
  }
  if (!db.prepare("PRAGMA table_info(local_auth_credentials)").all().some(c => c.name === "email_verification_expires_at")) {
    db.exec(`BEGIN IMMEDIATE;
      ALTER TABLE local_auth_credentials ADD COLUMN email_verification_expires_at TEXT;
      UPDATE local_auth_credentials SET email_verification_expires_at=strftime('%Y-%m-%dT%H:%M:%fZ',created_at,'+1 day')
        WHERE email_verification_token_hash IS NOT NULL;
      COMMIT;`);
  }
  const columns = db.prepare("PRAGMA table_info(profiles)").all();
  if (!columns.some((c) => c.name === "mfa_pending_secret_encrypted")) {
    db.exec("ALTER TABLE profiles ADD COLUMN mfa_pending_secret_encrypted TEXT");
  }
  if (!columns.some((c) => c.name === "mfa_last_used_step")) {
    db.exec("ALTER TABLE profiles ADD COLUMN mfa_last_used_step INTEGER");
  }
  if (!db.prepare("PRAGMA table_info(checkin_settings)").all().some((c) => c.name === "last_reminder_at")) {
    db.exec("ALTER TABLE checkin_settings ADD COLUMN last_reminder_at TEXT");
  }
  ensureColumn(
    db,
    "emergency_contacts_json",
    "ALTER TABLE emergency_cards ADD COLUMN emergency_contacts_json TEXT NOT NULL DEFAULT '[]'"
  );
  ensureColumn(
    db,
    "show_blood_group",
    "ALTER TABLE emergency_cards ADD COLUMN show_blood_group INTEGER NOT NULL DEFAULT 0"
  );
  ensureColumn(
    db,
    "show_allergies",
    "ALTER TABLE emergency_cards ADD COLUMN show_allergies INTEGER NOT NULL DEFAULT 0"
  );
  ensureColumn(
    db,
    "show_emergency_contacts",
    "ALTER TABLE emergency_cards ADD COLUMN show_emergency_contacts INTEGER NOT NULL DEFAULT 0"
  );

  db.exec(BENEFICIARY_SUMMARY_DDL);
  globalForSqlite.__digitalEstateSqlite = db;
  globalForSqlite.__digitalEstateDbPath = targetPath;
  return db;
}

function ensureColumn(db: DatabaseSync, column: string, alterSql: string): void {
  const columns = db.prepare("PRAGMA table_info(emergency_cards)").all() as Array<{
    name: string;
  }>;
  if (!columns.some((item) => item.name === column)) db.exec(alterSql);
}

export function resetLocalDbConnectionForTests(): void {
  if (globalForSqlite.__digitalEstateSqlite) {
    try {
      globalForSqlite.__digitalEstateSqlite.close();
    } catch {
      // ignore close errors
    }
  }
  globalForSqlite.__digitalEstateSqlite = undefined;
  globalForSqlite.__digitalEstateDbPath = undefined;
}

export function runInTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getLocalDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback failure
    }
    throw err;
  }
}
