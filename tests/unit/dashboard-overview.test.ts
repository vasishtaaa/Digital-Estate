import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireApiAuth, getOwnerEstate, requireEstateOwner, repo } = vi.hoisted(() => {
  const list = () => vi.fn().mockResolvedValue([]);
  const lookup = () => vi.fn().mockResolvedValue(null);
  return {
    requireApiAuth: vi.fn(),
    getOwnerEstate: vi.fn(),
    requireEstateOwner: vi.fn(),
    repo: {
      listAssetsByEstate: list(),
      listAssetFilesByEstate: list(),
      listBeneficiariesByEstate: list(),
      listVerifiersByEstate: list(),
      listAssetPermissionsByEstate: list(),
      getCheckinSettingsByEstate: lookup(),
      listAccessRequestsByEstate: list(),
      getEmergencyCardByEstate: lookup(),
      listNotificationsByUser: list(),
      listAuditLogs: list(),
    },
  };
});
vi.mock("@/lib/db/repository", () => ({ getDbRepo: () => repo }));
vi.mock("@/lib/services/access-control", () => ({
  getPrimaryEstateForOwner: getOwnerEstate,
  requireEstateOwner,
}));
vi.mock("@/lib/api/http", async (original) => ({
  ...await original<typeof import("@/lib/api/http")>(),
  requireApiAuth,
  withRateLimit: (_policy: string, handler: (auth: unknown, req: NextRequest) => Promise<Response>) => async (req: NextRequest) => {
    const auth = await requireApiAuth();
    return auth instanceof Response ? auth : handler(auth, req);
  },
}));
vi.mock("@/lib/services/trust-graph", () => ({ buildScopedTrustGraph: vi.fn() }));

import { GET } from "@/app/api/dashboard/overview/route";
import { buildScopedTrustGraph } from "@/lib/services/trust-graph";

const user = { id: "owner", email: "owner@example.test", full_name: "Fictional Owner", mfa_enabled: true };
const estate = { id: "estate", name: "Fictional Estate", owner_id: user.id, status: "active", created_at: new Date().toISOString() };
const request = (suffix = "") => new NextRequest("http://localhost/api/dashboard/overview" + suffix);

describe("owner dashboard overview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireApiAuth.mockResolvedValue({ user, sessionId: "test" });
    getOwnerEstate.mockResolvedValue(estate);
    requireEstateOwner.mockResolvedValue(estate);
    repo.listAssetsByEstate.mockResolvedValue([{ id: "dummy", name: "Fictional asset", category: "other", sensitivity_level: "standard" }]);
  });

  it("keeps dashboard data while reading each required dataset just once", async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const body = await response.json();
    expect(body.estate.id).toBe(estate.id);
    expect(body.metrics.totalAssets).toBe(1);
    expect(body.readiness).toHaveProperty("score");
    expect(body.recentActivity).toEqual([]);
    expect(body).not.toHaveProperty("trustGraph");
    expect(body.metrics).not.toHaveProperty("unreadNotifications");
    const { listNotificationsByUser, listAuditLogs, ...estateReads } = repo;
    for (const read of Object.values(estateReads)) {
      expect(read).toHaveBeenCalledExactlyOnceWith(estate.id);
    }
    expect(listAuditLogs).toHaveBeenCalledExactlyOnceWith({ estateId: estate.id, limit: 12 });
    expect(listNotificationsByUser).not.toHaveBeenCalled();
    expect(buildScopedTrustGraph).not.toHaveBeenCalled();
  });

  it("shows current assignments once without sharing contact details or revoked links", async () => {
    repo.listBeneficiariesByEstate.mockResolvedValueOnce([
      { id: "b", full_name: "Fictional Recipient", email: "private@example.test", relationship: "Partner", status: "accepted" },
      { id: "former", full_name: "Removed", status: "revoked" },
      { id: "invited", full_name: "Invited", status: "invited" },
    ]);
    repo.listAssetPermissionsByEstate.mockResolvedValueOnce([
      { asset_id: "dummy", beneficiary_id: "b" },
      { asset_id: "dummy", beneficiary_id: "b" },
      { asset_id: "dummy", beneficiary_id: "former" },
      { asset_id: "dummy", beneficiary_id: "invited", revoked_at: "2026-01-01" },
      { asset_id: "removed", beneficiary_id: "b" },
    ]);
    const { preview } = await (await GET(request())).json();
    expect(preview.people).toEqual([
      { id: "b", name: "Fictional Recipient", relationship: "Partner", status: "accepted", count: 1 },
      { id: "invited", name: "Invited", status: "invited", count: 0 },
    ]);
    expect(preview.records).toEqual([
      { id: "dummy", name: "Fictional asset", category: "other", recipient: "Fictional Recipient", count: 1 },
    ]);
  });

  it("keeps the empty overview private without loading estate data", async () => {
    getOwnerEstate.mockResolvedValueOnce(null);
    const response = await GET(request());
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ estate: null });
    expect(repo.listAssetsByEstate).not.toHaveBeenCalled();
  });

  it("does not read dashboard datasets if sign-in is missing", async () => {
    requireApiAuth.mockResolvedValueOnce(new Response(null, { status: 401 }));
    expect((await GET(request())).status).toBe(401);
    expect(getOwnerEstate).not.toHaveBeenCalled();
    expect(repo.listAssetsByEstate).not.toHaveBeenCalled();
  });

  it("leaves a disallowed estate request forbidden", async () => {
    requireEstateOwner.mockRejectedValueOnce(new Error("Forbidden"));
    expect((await GET(request("?estateId=not-owned"))).status).toBe(403);
    expect(requireEstateOwner).toHaveBeenCalledExactlyOnceWith("not-owned", user);
    expect(repo.listAssetsByEstate).not.toHaveBeenCalled();
  });

  it("excludes declined beneficiaries from both overview count and preview", async () => {
    repo.listBeneficiariesByEstate.mockResolvedValueOnce([
      { id: "d1", full_name: "Declined Person", relationship: "Sibling", status: "declined" },
    ]);
    const body = await (await GET(request())).json();
    expect(body.metrics.totalBeneficiaries).toBe(0);
    expect(body.preview.people).toEqual([]);
  });

  it("counts all active and invited beneficiaries while capping preview people at three", async () => {
    repo.listBeneficiariesByEstate.mockResolvedValueOnce([
      { id: "b1", full_name: "One", relationship: "Spouse", status: "accepted" },
      { id: "b2", full_name: "Two", relationship: "Child", status: "accepted" },
      { id: "b3", full_name: "Three", relationship: "Sibling", status: "invited" },
      { id: "b4", full_name: "Four", relationship: "Parent", status: "invited" },
      { id: "b5", full_name: "Declined", relationship: "Other", status: "declined" },
    ]);
    const body = await (await GET(request())).json();
    expect(body.metrics.totalBeneficiaries).toBe(4);
    expect(body.preview.people).toHaveLength(3);
  });
});
