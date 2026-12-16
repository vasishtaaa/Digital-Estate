import { expect, it } from "vitest";
import { loginDestination } from "@/lib/login-destination";

it("preserves an internal destination and falls back for ambiguous paths", () => {
  expect(loginDestination("/dashboard/vault?view=list", "/dashboard")).toBe("/dashboard/vault?view=list");
  for (const target of ["//outside.test", "https://outside.test", "/\\outside.test", "/..//outside.test", null]) {
    expect(loginDestination(target, "/admin")).toBe("/admin");
  }
});
