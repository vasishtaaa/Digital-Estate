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
