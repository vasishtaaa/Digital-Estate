import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("documents all required migrations and verifies privileged RPCs", () => {
  for (const file of ["README.md", "PROJECT_STATUS.md", "docs/03-database-design.md", "docs/05-security-testing-and-conclusions.md"]) {
    const text = readFileSync(file, "utf8");
    expect(text).toMatch(/required[\s\S]{0,200}001_schema\.sql[\s\S]{0,900}002_storage_and_rls\.sql[\s\S]{0,500}003_verification_engine\.sql[\s\S]{0,500}004_secure_workflow\.sql[\s\S]{0,300}005_scoped_demo\.sql[\s\S]{0,300}006_security_hardening\.sql/i);
  }
  const checks = readFileSync("supabase/verify_hardening.sql", "utf8");
  for (const rpc of ["cast_verification_vote", "finalize_waiting_period_release", "claim_checkin", "respond_pending_invitation"]) {
    expect(checks).toContain(rpc);
  }
});
