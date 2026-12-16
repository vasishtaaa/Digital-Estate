import { expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

it("issues fresh script nonces, overrides caller values and protects emergency URLs", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  try {
    const call = () => proxy(new NextRequest("https://estate.test/emergency-card/fixture", {
      headers: { "x-nonce": "attacker" },
    }));
    const first = await call();
    const policy = first.headers.get("content-security-policy")!;
    const scripts = policy.split(";").find((d) => d.includes("script-src"))!;
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain("unsafe-");
    const nonce = first.headers.get("x-middleware-request-x-nonce");
    expect(nonce).toBeTruthy();
    expect(nonce).not.toBe("attacker");
    expect(scripts).toContain("'nonce-" + nonce + "'");
    expect((await call()).headers.get("content-security-policy")).not.toBe(policy);
    expect(first.headers.get("referrer-policy")).toBe("no-referrer");
    expect(first.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  } finally { vi.unstubAllEnvs(); }
});
