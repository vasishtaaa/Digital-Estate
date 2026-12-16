import { afterEach, expect, it, vi } from "vitest";
import { resetLocalDbConnectionForTests } from "@/lib/db/local-db";
import { localRepo } from "@/lib/db/repository";
import { registerUser } from "@/lib/services/auth";
import { getPrimaryEstateForOwner } from "@/lib/services/access-control";
import {
  inviteBeneficiary, inviteTrustedVerifier, respondToInvitation,
  revokeBeneficiaryRole, revokeVerifierRole,
} from "@/lib/services/people";

afterEach(() => {
  resetLocalDbConnectionForTests();
  vi.unstubAllEnvs();
});

it.each(["beneficiary", "verifier"])("prevents stale and concurrent %s acceptance", async (role) => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("DIGITALESTATE_DB_PATH", ":memory:");
  vi.stubEnv("EMAIL_PROVIDER", "");
  const create = async (email: string) => (await registerUser({
    fullName: "Test Person", email, password: "Password1234",
  })).profile;
  const owner = await create("owner@test.local");
  const user = await create("member@test.local");
  const estate = (await getPrimaryEstateForOwner(owner.id))!;
  const input = { estateId: estate.id, fullName: user.full_name, email: user.email, relationship: "Friend" };
  const invite = async () => {
    const result = role === "beneficiary" ? await inviteBeneficiary(owner, input) : await inviteTrustedVerifier(owner, input);
    const record = "beneficiary" in result ? result.beneficiary : result.verifier;
    return { record, rawToken: result.invitationUrl.split("token=")[1] };
  };
  await Promise.all([
    localRepo.updateProfile(user.id, { phone: "1234567890" }),
    localRepo.updateProfile(user.id, { preferred_name: "Sam" }),
  ]);
  expect(await localRepo.getProfileById(user.id)).toMatchObject({ phone: "1234567890", preferred_name: "Sam" });
  const first = await invite();
  expect(first.record.user_id).toBeNull();
  const respond = (rawToken: string, decision: "accept" | "decline" = "accept") =>
    respondToInvitation({ user, rawToken, decision });
  await expect(respond(first.rawToken)).rejects.toThrow(/Forbidden/);
  await localRepo.updateProfile(user.id, { email_verified: true });
  user.email_verified = true;
  if (role === "beneficiary") await revokeBeneficiaryRole(owner, first.record.id);
  else await revokeVerifierRole(owner, first.record.id);
  await expect(respond(first.rawToken)).rejects.toThrow(/Forbidden/);
  const stale = role === "beneficiary"
    ? await localRepo.updateBeneficiaryIfStatus(first.record.id, first.record.status, { status: "accepted" })
    : await localRepo.updateVerifierIfStatus(first.record.id, first.record.status, { status: "accepted" });
  expect(stale).toBeNull();
  const second = await invite();
  expect(second.record.id).toBe(first.record.id);
  await expect(respond(first.rawToken)).rejects.toThrow(/Forbidden/);
  await respond(second.rawToken, "decline");
  const third = await invite();
  const race = await Promise.allSettled([respond(third.rawToken), respond(third.rawToken)]);
  expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
});
