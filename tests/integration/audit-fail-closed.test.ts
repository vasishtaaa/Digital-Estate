import { expect, it, vi } from "vitest";
import { recordAuditEvent } from "@/lib/services/audit";
import { localRepo } from "@/lib/db/repository";

it("strips nested credentials in arrays and keeps non-sensitive context", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  const insert = vi.spyOn(localRepo, "appendAuditLog").mockResolvedValue(undefined);
  try {
    await recordAuditEvent({
      action: "test", resourceType: "profile", resourceId: "fixture", status: "success",
      metadata: { meta: { newPassword: "x", rows: [{ Authorization: "raw", OTP: "123", count: 2 }] } },
    });
    expect(insert.mock.calls[0][0].metadata_json).toEqual({
      meta: { rows: [{ count: 2 }] },
      _signature: { keyId: expect.any(String), digest: expect.stringMatching(/^[a-f0-9]{64}$/) },
    });
  } finally {
    insert.mockRestore();
    vi.unstubAllEnvs();
  }
});
