import { mapMisuseReport } from "../mappers";
import type { MisuseReport } from "@/types/database";
import { admin, unwrap } from "./shared";

export const moderation = {
  async listMisuseReports(): Promise<MisuseReport[]> {
    const { data } = await admin()
      .from("misuse_reports")
      .select("*")
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapMisuseReport);
  },
  async createMisuseReport(
    input: Omit<MisuseReport, "id" | "admin_notes" | "resolved_by" | "created_at" | "updated_at">
  ): Promise<MisuseReport> {
    const { data, error } = await admin()
      .from("misuse_reports")
      .insert(input)
      .select("*")
      .single();
    return mapMisuseReport(unwrap(data, error, "Failed to submit misuse report"));
  },
  async updateMisuseReport(
    id: string,
    patch: Partial<{
      status: MisuseReport["status"];
      admin_notes: string;
      resolved_by: string | null;
    }>
  ): Promise<MisuseReport | null> {
    const { data } = await admin()
      .from("misuse_reports")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    return data ? mapMisuseReport(data) : null;
  },

  async purgeDemoData(): Promise<{
    assetPaths: string[];
    evidencePaths: string[];
    legacyPaths: string[];
  }> {
    const { data: estates } = await admin()
      .from("estates")
      .select("id")
      .eq("is_demo", true);
    const estateIds = (estates ?? []).map((e) => String(e.id));
    const assetPaths: string[] = [];
    const evidencePaths: string[] = [];
    const legacyPaths: string[] = [];
    if (estateIds.length > 0) {
      const { data: af } = await admin()
        .from("asset_files")
        .select("storage_path")
        .in("estate_id", estateIds);
      (af ?? []).forEach((r) => assetPaths.push(String(r.storage_path)));
      const { data: ev } = await admin()
        .from("verification_evidence")
        .select("storage_path")
        .in("estate_id", estateIds);
      (ev ?? []).forEach((r) => evidencePaths.push(String(r.storage_path)));
      const { data: lm } = await admin()
        .from("legacy_messages")
        .select("attachment_storage_path")
        .in("estate_id", estateIds)
        .not("attachment_storage_path", "is", null);
      (lm ?? []).forEach((r) => legacyPaths.push(String(r.attachment_storage_path)));
    }
    await admin().from("estates").delete().eq("is_demo", true);
    await admin().from("profiles").delete().eq("is_demo_account", true);
    return { assetPaths, evidencePaths, legacyPaths };
  },
};
