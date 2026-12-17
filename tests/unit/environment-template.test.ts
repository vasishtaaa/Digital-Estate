import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("documents environment variables in the example, including optional settings", () => {
  const template = readFileSync(".env.example", "utf8");
  const documented = new Set(
    Array.from(template.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm), match => match[1])
  );
  const files = globSync(["src/**/*.{ts,tsx}", "scripts/*.mjs", "*.config.*", "vercel.ts"]);
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/\bprocess\.env\.([A-Z][A-Z0-9_]*)\b|\breadSecret\("([A-Z_]+)"\)/g)) {
      expect(documented, file).toContain(match[1] ?? match[2]);
    }
  }
});
