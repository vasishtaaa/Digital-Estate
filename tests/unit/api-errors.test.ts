import { expect, it, vi } from "vitest";
import { toErrorResponse, parseUuidParam } from "@/lib/api/http";
import { Forbidden } from "@/lib/errors";

it("returns typed denials and hides unexpected error details behind a request ID", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const res = toErrorResponse(new Error("internal database details"));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Something went wrong.", requestId: expect.any(String) });
    expect(toErrorResponse(new Forbidden("Locked until release.")).status).toBe(403);
    expect(parseUuidParam("invalid")?.status).toBe(400);
  } finally { log.mockRestore(); }
});

it("removes private fields from nested API output", async () => {
  const { jsonOk } = await import("@/lib/api/http");
  const keys = ["storage_path", "iv", "auth_tag", "token_hash", "mfa_secret_encrypted", "password_hash", "salt"];
  const response = jsonOk({ items: [{ id: "safe", ...Object.fromEntries(keys.map(key => [key, "private"])) }] });
  expect(await response.json()).toEqual({ items: [{ id: "safe" }] });
});
