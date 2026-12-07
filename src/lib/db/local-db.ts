import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SQLITE_DDL } from "./sqlite-schema";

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

  globalForSqlite.__digitalEstateSqlite = db;
  globalForSqlite.__digitalEstateDbPath = targetPath;
  return db;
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
