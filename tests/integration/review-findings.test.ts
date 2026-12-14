import { GET as listLetters } from "@/app/api/legacy-messages/route";
import { DELETE as revoke } from "@/app/api/permissions/route";
import { resetRateLimitForTests } from "@/lib/security/rate-limit";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as listRequests } from "@/app/api/requests/route";
import { POST as submitReport } from "@/app/api/misuse-reports/route";
import { GET as listNotifications } from "@/app/api/notifications/route";

const { auth, repo } = vi.hoisted(() => ({
  auth: { user: { id: "reporter", email: "reviewer@example.test", email_verified: true }, sessionId: "test" },
  repo: {
    getAssetPermissionById: vi.fn(),
    revokeAssetPermission: vi.fn(),
    listLegacyMessagesByEstate: vi.fn(),
    getLegacyMessageById: vi.fn(),
    getEstateById: vi.fn(),
    listBeneficiariesByEstate: vi.fn(),
    listVerifiersByEstate: vi.fn(),
    createMisuseReport: vi.fn(),
    appendAuditLog: vi.fn(),
    listEstatesByOwner: vi.fn(),
    listBeneficiariesByUser: vi.fn(),
    listVerifiersByUser: vi.fn(),
    listAccessRequestsByRequester: vi.fn(),
    listAccessRequestsByEstate: vi.fn(),
    listRequestAssetIds: vi.fn(),
    listVerificationVotesByRequest: vi.fn(),
    listVerificationEvidenceByRequest: vi.fn(),
    getBeneficiaryById: vi.fn(),
    countUnreadNotifications: vi.fn().mockResolvedValue(1),
    listNotificationsByUser: vi.fn(),
  },
}));
vi.mock("@/lib/db/repository", () => ({ getDbRepo: () => repo }));
vi.mock("@/lib/api/http", async original => ({
  ...await original<typeof import("@/lib/api/http")>(),
  requireApiAuth: async () => auth,
}));

const estateId = "73fa2dc1-353d-4db1-87ad-943b700d3781";
const record = { id: estateId, owner_id: "owner", name: "Test estate" };
const report = (estate?: string) => submitReport(new NextRequest("https://estate.test/api/misuse-reports", {
  method: "POST",
  body: JSON.stringify({ estateId: estate, category: "other", details: "A report for the review team." }),
}));

beforeEach(() => {
  resetRateLimitForTests();
  repo.createMisuseReport.mockResolvedValue({ id: "test-report" });
  repo.getEstateById.mockResolvedValue(record);
  repo.listBeneficiariesByEstate.mockResolvedValue([]);
  repo.listVerifiersByEstate.mockResolvedValue([]);
});
afterEach(() => vi.resetAllMocks());

it("requires ownership or an accepted, current role before attaching an estate to a report", async () => {
  expect((await report(estateId)).status).toBe(403);
  repo.listBeneficiariesByEstate.mockResolvedValue([{ status: "accepted", user_id: "reporter", revoked_at: "2026-12-01" }]);
  expect((await report(estateId)).status).toBe(403);
  expect(repo.createMisuseReport).not.toHaveBeenCalled();
  repo.listVerifiersByEstate.mockResolvedValue([{ status: "accepted", user_id: "reporter", revoked_at: null }]);
  expect((await report(estateId)).status).toBe(201);
  expect(repo.createMisuseReport).toHaveBeenLastCalledWith(expect.objectContaining({ estate_id: estateId }));
  expect((await report()).status).toBe(201);
  expect(repo.createMisuseReport).toHaveBeenLastCalledWith(expect.objectContaining({ estate_id: null }));
  repo.getEstateById.mockResolvedValue({ ...record, owner_id: auth.user.id });
  expect((await report(estateId)).status).toBe(201);
});

it("returns vote and evidence summaries with the current verifier’s vote status", async () => {
  repo.listEstatesByOwner.mockResolvedValue([]);
  repo.listBeneficiariesByUser.mockResolvedValue([]);
  repo.listVerifiersByUser.mockResolvedValue([{ estate_id: estateId, status: "accepted" }]);
  repo.listAccessRequestsByEstate.mockResolvedValue([{ id: "request", estate_id: estateId }]);
  repo.listRequestAssetIds.mockResolvedValue([]);
  repo.listVerificationVotesByRequest.mockResolvedValue([
    { id: "vote", decision: "approve", verifier_user_id: "reporter", comment: "Private note", verifier_id: "verifier" },
  ]);
  repo.listVerificationEvidenceByRequest.mockResolvedValue([
    { id: "evidence", original_filename: "certificate.pdf", document_type: "death_certificate", file_size_bytes: 1024,
      encryption_iv: "iv", storage_path: "private-path", sha256_checksum: "checksum", uploaded_by: "uploader" },
  ]);
  const response = await listRequests(new NextRequest("https://estate.test/api/requests?scope=verifier"));
  const { requests } = await response.json();
  expect(requests[0]).toMatchObject({
    viewerHasVoted: true,
    votes: [{ id: "vote", decision: "approve" }],
    evidence: [{ id: "evidence", original_filename: "certificate.pdf", document_type: "death_certificate", file_size_bytes: 1024 }],
  });
  expect(JSON.stringify(requests)).not.toMatch(/verifier_user_id|Private note|encryption_iv|storage_path|sha256_checksum|uploaded_by/);
});

it("omits unsafe links from existing notification rows", async () => {
  repo.listNotificationsByUser.mockResolvedValue([
    { action_url: "https://outside.example/path", is_read: false },
    { action_url: "/dashboard/checkins", is_read: true },
  ]);
  const { notifications } = await (await listNotifications(new NextRequest("https://estate.test/api/notifications"))).json();
  expect(notifications.map((item: { action_url: string | null }) => item.action_url))
    .toEqual([null, "/dashboard/checkins"]);
});

it("derives permission ownership from the stored permission even without an estate parameter", async () => {
  const permissionId = "73fa2dc1-353d-4db1-87ad-943b700d3782";
  repo.getAssetPermissionById.mockResolvedValue({ estate_id: estateId });
  repo.revokeAssetPermission.mockResolvedValue(true);
  const request = () => new NextRequest("https://estate.test/api/permissions?permissionId=" + permissionId, { method: "DELETE" });
  expect((await revoke(request())).status).toBe(404);
  expect(repo.revokeAssetPermission).not.toHaveBeenCalled();
  repo.getEstateById.mockResolvedValue({ ...record, owner_id: auth.user.id });
  expect((await revoke(request())).status).toBe(200);
  expect(repo.revokeAssetPermission).toHaveBeenCalledWith(permissionId, estateId);
});

it("limits each reporter to five reports per hour", async () => {
  for (let i = 0; i < 5; i++) expect((await report()).status).toBe(201);
  expect((await report()).status).toBe(429);
  expect(repo.createMisuseReport).toHaveBeenCalledTimes(5);
});

it("returns only aggregate decisions and public evidence fields to the requester", async () => {
  repo.listEstatesByOwner.mockResolvedValue([]);
  repo.listBeneficiariesByUser.mockResolvedValue([]);
  repo.listVerifiersByUser.mockResolvedValue([]);
  repo.listAccessRequestsByRequester.mockResolvedValue([{ id: "request", estate_id: estateId, token_hash: "private" }]);
  repo.listRequestAssetIds.mockResolvedValue([]);
  repo.listVerificationVotesByRequest.mockResolvedValue([{ id: "vote", decision: "approve", comment: "secret" }]);
  repo.listVerificationEvidenceByRequest.mockResolvedValue([{ id: "ev", document_type: "other", file_size_bytes: 23, created_at: "today", storage_path: "private" }]);
  const response = await listRequests(new NextRequest("https://estate.test/api/requests?scope=beneficiary"));
  const { requests: [item] } = await response.json();
  expect(item.approvalCount).toBe(1);
  expect(item.evidence).toEqual([{ id: "ev", label: "other", size: 23, uploaded_at: "today" }]);
  expect(item).not.toHaveProperty("votes");
  expect(item).not.toHaveProperty("token_hash");
});

it("lists legacy metadata without per-letter reads or decryption", async () => {
  repo.getEstateById.mockResolvedValue({ ...record, owner_id: auth.user.id });
  repo.listLegacyMessagesByEstate.mockResolvedValue([{ id: "a", encrypted_body: "secret" }, { id: "b" }]);
  const response = await listLetters(new NextRequest("https://estate.test/api/legacy-messages?estateId=" + estateId));
  const data = await response.json();
  expect(data.messages).toHaveLength(2);
  expect(data.messages[0]).not.toHaveProperty("body");
  expect(repo.getLegacyMessageById).not.toHaveBeenCalled();
});

it("bounds notification pages and rejects invalid cursors", async () => {
  repo.listNotificationsByUser.mockResolvedValue([
    { id: estateId, created_at: "2026-12-14T12:00:00Z", action_url: "//outside.test" },
    { id: "older" },
  ]);
  const page = (query: string) => listNotifications(new NextRequest("https://estate.test/api/notifications?" + query));
  const result = await (await page("limit=1")).json();
  expect(result.notifications).toHaveLength(1);
  expect(result.notifications[0].action_url).toBeNull();
  expect(result.nextCursor).toBeTruthy();
  expect((await page("cursor=invalid")).status).toBe(400);
  expect((await page("limit=101")).status).toBe(400);
});
