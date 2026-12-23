import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as register } from "@/app/api/auth/register/route";
import { GET, POST } from "@/app/api/invitations/respond/route";
import { getAcceptedBeneficiaryForEstate } from "@/lib/services/access-control";

const profile = { id: "user", email: "invitee@example.org", email_verified: false };
const invitation = { id: "inv", invitee_email: profile.email, status: "pending", role_type: "beneficiary",
  expires_at: "2099-01-01", token_hash: "secret", invited_by: "owner", estate_id: "estate" };
vi.mock("@/lib/services/auth", () => ({
  getCurrentSession: async () => ({ user: profile, sessionId: "test" }),
  registerUser: async () => ({ profile, verificationUrlPreview: "secret" }),
  createDirectSessionForUser: async () => "session",
}));
vi.mock("@/lib/db/repository", () => ({
  getDbRepo: () => ({
    listInvitationsByEmail: async () => [invitation],
    getEstateById: async () => ({ name: "Estate", owner_id: "owner" }),
    getProfileById: async () => ({ full_name: "Owner" }),
    listBeneficiariesByEstate: async () => [{ user_id: "other", email: profile.email, status: "accepted" }],
  }),
}));
afterEach(() => { profile.email_verified = false; vi.unstubAllEnvs(); });
function request(body: object) {
  return new NextRequest("https://example.org/api", { method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json" } });
}
it("rejects unverified invitation actions and hides the inbox", async () => {
  expect((await POST(request({ invitationId: "a7cd7d06-e6d9-4104-9b33-4e94fd700268", decision: "accept" }))).status).toBe(403);
  expect((await GET()).status).toBe(403);
});
it("returns only public invitation fields and rejects email-only memberships", async () => {
  profile.email_verified = true;
  expect((await (await GET()).json()).invitations).toEqual([{ id: "inv", status: "pending",
    role_type: "beneficiary", expires_at: "2099-01-01", estateName: "Estate", ownerName: "Owner" }]);
  expect(await getAcceptedBeneficiaryForEstate("estate", profile as Parameters<typeof getAcceptedBeneficiaryForEstate>[1])).toBeNull();
});
it("omits verification secrets from registration outside development", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  const response = await register(request({ adult: true, termsAccepted: true, privacyConsent: true, noticeVersion: "india-demo-v1", email: profile.email, fullName: "Test User", password: "Passphrase123" }));
  expect(response.status).toBe(201);
  expect(await response.json()).not.toHaveProperty("verificationUrlPreview");
});

it.each([
  { adult: false }, { adult: undefined }, { adult: "true" },
  { privacyConsent: false }, { termsAccepted: false }, { noticeVersion: "expired" },
])("refuses registration with invalid declarations %j", async invalid => {
  const response = await register(request({
    email: profile.email, fullName: "Test User", password: "Passphrase123",
    adult: true, termsAccepted: true, privacyConsent: true, noticeVersion: "india-demo-v1",
    ...invalid,
  }));
  expect(response.status).toBe(400);
});
