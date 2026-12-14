import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { updateAssetSchema } from "@/lib/validation/schemas";
import { PATCH } from "@/app/api/vault/assets/[assetId]/route";
import * as sessionService from "@/lib/services/auth";
import { registerUser } from "@/lib/services/auth";
import { getPrimaryEstateForOwner } from "@/lib/services/access-control";
import { createVaultAsset } from "@/lib/services/vault";
import { localRepo } from "@/lib/db/repository";
import { getLocalDb, resetLocalDbConnectionForTests } from "@/lib/db/local-db";

afterEach(() => {
  resetLocalDbConnectionForTests();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("does not add creation defaults to a sparse asset patch", () => {
  expect(updateAssetSchema.parse({ name: "Renamed" })).toEqual({ name: "Renamed" });
  expect(updateAssetSchema.safeParse({ currency: "usd" }).success).toBe(false);
  expect(updateAssetSchema.safeParse({ estateId: "another" }).success).toBe(false);
});

it("persists only the renamed field and modification timestamp", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("DIGITALESTATE_DB_PATH", ":memory:");
  vi.stubEnv("EMAIL_PROVIDER", "");
  const { profile } = await registerUser({ fullName: "Test Owner", email: "patch@test.local", password: "Password1234" });
  vi.spyOn(sessionService, "getCurrentSession").mockResolvedValue({ user: profile, sessionId: "test" });
  const estate = (await getPrimaryEstateForOwner(profile.id))!;
  const before = await createVaultAsset(profile, {
    estateId: estate.id, name: "Original", category: "insurance_policy",
    description: "Keep me", institutionName: "Provider", maskedReference: "****123",
    estimatedValue: 500, currency: "INR", accessConditions: "On approval",
    sensitivityLevel: "standard", isEssential: false,
  });
  const db = getLocalDb();
  const raw = () => db.prepare("SELECT * FROM assets WHERE id=?").get(before.id)!;
  expect(raw().description).not.toBe(before.description);
  // Legacy plaintext may itself start with the envelope prefix.
  db.prepare("UPDATE assets SET metadata_encrypted=0, description=?, institution_name=?, masked_reference=? WHERE id=?")
    .run("enc:v1:original note", before.institution_name, before.masked_reference, before.id);
  expect((await localRepo.getAssetById(before.id))?.description).toBe("enc:v1:original note");
  const res = await PATCH(new NextRequest("https://estate.test/api", {
    method: "PATCH", body: JSON.stringify({ name: "Renamed" }),
  }), { params: Promise.resolve({ assetId: before.id }) });
  expect(res.status).toBe(200);
  const after = await localRepo.getAssetById(before.id);
  expect(raw().metadata_encrypted).toBe(1);
  expect(raw().institution_name).not.toBe(before.institution_name);
  expect(after).toEqual({ ...before, description: "enc:v1:original note", name: "Renamed", updated_at: expect.any(String) });
});

it("allows only one competing reservation when both would exceed quota", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("DIGITALESTATE_DB_PATH", ":memory:");
  vi.stubEnv("EMAIL_PROVIDER", "");
  const { profile } = await registerUser({ fullName: "Quota Owner", email: "quota@test.local", password: "Password1234" });
  const estate = (await getPrimaryEstateForOwner(profile.id))!;
  const bytes = Math.floor(estate.storage_quota_bytes * 0.6);
  const results = await Promise.all([localRepo.reserveStorage(estate.id, bytes), localRepo.reserveStorage(estate.id, bytes)]);
  expect(results.sort()).toEqual([false, true]);
  await localRepo.releaseStorage(estate.id, bytes);
  expect((await localRepo.getEstateById(estate.id))?.storage_used_bytes).toBe(0);
});

it("reads missing primary estates without provisioning one and enforces uniqueness", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("DIGITALESTATE_DB_PATH", ":memory:");
  const profile = await localRepo.createProfile({ id: crypto.randomUUID(), email: "empty@test.local", full_name: "Empty" });
  expect(await getPrimaryEstateForOwner(profile.id)).toBeNull();
  expect(await localRepo.listEstatesByOwner(profile.id)).toEqual([]);
  const input = { owner_id: profile.id, name: "Primary", is_primary: true };
  const first = await localRepo.createEstate(input);
  await expect(localRepo.createEstate(input)).rejects.toThrow();
  expect((await getPrimaryEstateForOwner(profile.id))?.id).toBe(first.id);
});
