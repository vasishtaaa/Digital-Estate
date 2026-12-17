import { describe, expect, it } from "vitest";
import { publicPageviewUrl } from "@/lib/analytics/public-pageviews";

const origin = "https://preview.example.com";

describe("public analytics URL policy", () => {
  it.each(["/", "/about", "/how-it-works", "/security"])("allows only the clean URL for %s", (path) => {
    expect(publicPageviewUrl(origin + path + "?code=fictional#access_token=fictional", origin, path))
      .toBe(origin + path);
  });

  it.each([
    "/emergency-card/fictional-token",
    "/reset-password",
    "/forgot-password",
    "/login",
    "/register",
    "/admin-login",
    "/dashboard",
    "/beneficiary",
    "/verifier",
    "/invitations/accept",
    "/team-demo-data",
    "/demo",
    "/about/private",
    "/unknown",
  ])("drops %s", (path) => {
    expect(publicPageviewUrl(origin + path + "?code=fictional", origin, path)).toBeNull();
  });

  it("drops a stale pageview after a navigation to a private page", () => {
    expect(publicPageviewUrl(origin + "/", origin, "/reset-password")).toBeNull();
  });

  it("drops malformed and non-local URLs", () => {
    expect(publicPageviewUrl("not-a-url", origin, "/")).toBeNull();
    expect(publicPageviewUrl("https://unrelated.example.com/", origin, "/")).toBeNull();
  });
});
