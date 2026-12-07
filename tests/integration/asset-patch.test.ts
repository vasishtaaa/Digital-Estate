import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { updateAssetSchema } from "@/lib/validation/schemas";
import { PATCH } from "@/app/api/vault/assets/[assetId]/route";
import * as http from "@/lib/api/http";
import { registerUser } from "@/lib/services/auth";
import { getPrimaryEstateForOwner } from "@/lib/services/access-control";
import { createVaultAsset } from "@/lib/services/vault";
import { localRepo } from "@/lib/db/repository";
import { resetLocalDbConnectionForTests } from "@/lib/db/local-db";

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
  vi.spyOn(http, "requireApiAuth").mockResolvedValue({ user: profile, sessionId: "test" });
  const estate = await getPrimaryEstateForOwner(profile.id);
  const before = await createVaultAsset(profile, {
    estateId: estate.id, name: "Original", category: "insurance_policy",
    description: "Keep me", institutionName: "Provider", maskedReference: "****123",
    estimatedValue: 500, currency: "INR", accessConditions: "On approval",
    sensitivityLevel: "standard", isEssential: false,
  });
  const res = await PATCH(new NextRequest("https://estate.test/api", {
    method: "PATCH", body: JSON.stringify({ name: "Renamed" }),
  }), { params: Promise.resolve({ assetId: before.id }) });
  expect(res.status).toBe(200);
  const after = await localRepo.getAssetById(before.id);
  expect(after).toEqual({ ...before, name: "Renamed", updated_at: expect.any(String) });
});
