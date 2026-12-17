import crypto from "node:crypto";
import { getLocalDb, runInTransaction } from "../local-db";
import { mapMisuseReport } from "../mappers";
import type { MisuseReport } from "@/types/database";
import { nowIso, queryAll, queryOne, updateWhere } from "./shared";

export const moderation = {
  // ---- Misuse Reports ----
  async listMisuseReports(): Promise<MisuseReport[]> {
    return queryAll("SELECT * FROM misuse_reports ORDER BY created_at DESC").map(
      mapMisuseReport
    );
  },
  async createMisuseReport(
    input: Omit<MisuseReport, "id" | "admin_notes" | "resolved_by" | "created_at" | "updated_at">
  ): Promise<MisuseReport> {
    const id = crypto.randomUUID();
    const now = nowIso();
    getLocalDb()
      .prepare(
        `INSERT INTO misuse_reports (
          id, estate_id, reported_by, target_user_id, category, details, status, admin_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?)`
      )
      .run(
        id,
        input.estate_id,
        input.reported_by,
        input.target_user_id,
        input.category,
        input.details,
        input.status,
        now,
        now
      );
    return mapMisuseReport(
      queryOne("SELECT * FROM misuse_reports WHERE id = ?", [id])!
    );
  },
  async updateMisuseReport(
    id: string,
    patch: Partial<{
      status: MisuseReport["status"];
      admin_notes: string;
      resolved_by: string | null;
    }>
  ): Promise<MisuseReport | null> {
    const row = updateWhere("misuse_reports", id, patch);
    return row ? mapMisuseReport(row) : null;
  },

  // ---- Demo Reset ----
  async purgeDemoData(): Promise<{
    assetPaths: string[];
    evidencePaths: string[];
    legacyPaths: string[];
  }> {
    const demoEstates = queryAll("SELECT id FROM estates WHERE is_demo = 1");
    const estateIds = demoEstates.map((r) => String(r.id));
    const assetPaths: string[] = [];
    const evidencePaths: string[] = [];
    const legacyPaths: string[] = [];

    for (const eid of estateIds) {
      queryAll("SELECT storage_path FROM asset_files WHERE estate_id = ?", [eid]).forEach(
        (r) => assetPaths.push(String(r.storage_path))
      );
      queryAll("SELECT storage_path FROM verification_evidence WHERE estate_id = ?", [
        eid,
      ]).forEach((r) => evidencePaths.push(String(r.storage_path)));
      queryAll(
        "SELECT attachment_storage_path FROM legacy_messages WHERE estate_id = ? AND attachment_storage_path IS NOT NULL",
        [eid]
      ).forEach((r) => legacyPaths.push(String(r.attachment_storage_path)));
    }

    runInTransaction((db) => {
      db.prepare("DELETE FROM estates WHERE is_demo = 1").run();
      db.prepare("DELETE FROM profiles WHERE is_demo_account = 1").run();
    });

    return { assetPaths, evidencePaths, legacyPaths };
  },
};
