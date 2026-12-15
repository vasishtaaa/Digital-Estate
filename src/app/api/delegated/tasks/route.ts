import crypto from "node:crypto";
import { jsonError, jsonOk, mapServiceErrorToStatus, requireApiAuth } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { delegationRecordSchema } from "@/lib/validation/feature-schemas";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  try {
    const email = auth.user.email.trim().toLowerCase();
    const emailKey = crypto.createHash("sha256").update(email).digest("hex");
    const repo = getDbRepo();
    const records = await repo.listEstateFeatureRecordsByKey("delegation", emailKey);
    const now = Date.now();
    const tasks: Array<{
      id: string;
      estateName: string;
      ownerName: string;
      delegateName: string;
      taskCategories: string[];
      taskInstructions: string;
      expiresAt: string;
    }> = [];

    for (const record of records) {
      const parsed = delegationRecordSchema.safeParse(record.payload);
      if (!parsed.success) {
        throw new Error("A saved delegation record has invalid task data.");
      }
      const status = record.payload.status;
      const expiresAt = record.payload.expiresAt;
      const expiryMs = typeof expiresAt === "string" ? Date.parse(expiresAt) : Number.NaN;
      if (status === "active" && !Number.isFinite(expiryMs)) {
        throw new Error("A saved delegation has an invalid expiry.");
      }
      if (
        status !== "active" ||
        expiryMs <= now ||
        parsed.data.delegateEmail !== email
      ) {
        continue;
      }
      if (typeof expiresAt !== "string") continue;

      const estate = await repo.getEstateById(record.estate_id);
      if (!estate || estate.owner_id !== record.owner_id) {
        throw new Error("Delegation estate ownership could not be verified.");
      }
      const owner = await repo.getProfileById(record.owner_id);
      tasks.push({
        id: record.id,
        estateName: estate.name,
        ownerName: owner?.full_name ?? "Estate owner",
        delegateName: parsed.data.delegateName,
        taskCategories: parsed.data.taskCategories,
        taskInstructions: parsed.data.taskInstructions,
        expiresAt,
      });
    }

    tasks.sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
    return jsonOk({ tasks });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to load delegated tasks.",
      mapServiceErrorToStatus(error)
    );
  }
}
