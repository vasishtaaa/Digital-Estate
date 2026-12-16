import { expect, it } from "vitest";
import { auditPageParams, auditCursor } from "@/lib/api/audit-page";
import { phoneSchema } from "@/lib/validation/schemas";

it("validates bounded audit requests and round trips precise cursor timestamps", () => {
  const last = { id: crypto.randomUUID(), created_at: "2026-11-13T14:01:02.123456+00:00" };
  expect(auditPageParams(new URLSearchParams({ cursor: auditCursor(last), limit: "20" }))).toEqual({ cursor: last, limit: 20 });
  expect(auditPageParams(new URLSearchParams("limit=501"))).toBeNull();
  expect(auditPageParams(new URLSearchParams("cursor=bad"))).toBeNull();
});
it("validates optional contact numbers consistently", () => {
  expect(phoneSchema.safeParse("+91 (080) 123-4567").success).toBe(true);
  expect(phoneSchema.safeParse("call tomorrow").success).toBe(false);
});
