import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { SQLITE_DDL } from "@/lib/db/sqlite-schema";

const sql = readFileSync("supabase/migrations/006_security_hardening.sql", "utf8");
it("denies authenticated core writes and preserves the scoped demo", () => {
  expect(sql).toMatch(/REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM authenticated/);
  expect(sql).toContain("GRANT UPDATE (last_checkin) ON public.demo_estates TO authenticated");
});
for (const table of ["assets", "beneficiaries", "trusted_verifiers"]) {
  it("rejects an estate owner mismatch on " + table, () => {
    const db = new DatabaseSync(":memory:");
    try {
      db.exec(SQLITE_DDL);
      expect(() => db.exec("INSERT INTO " + table + " (estate_id,owner_id) VALUES ('missing','wrong')"))
        .toThrow(/estate owner mismatch/);
      expect(sql).toContain("ALTER TABLE public." + table + " ADD CONSTRAINT");
    } finally {
      db.close();
    }
  });
}

it("removes the broad profile update policy without granting protected columns", () => {
  expect(sql).toContain('DROP POLICY "Users update own profile" ON public.profiles;');
  expect(sql).not.toMatch(/GRANT\s+UPDATE[^;]*ON\s+public\.profiles/i);
});
