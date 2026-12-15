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
