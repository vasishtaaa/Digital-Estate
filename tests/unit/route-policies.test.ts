import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("assigns a rate policy to every exported API handler", () => {
  const routes = globSync("src/app/api/**/route.ts");
  expect(routes.length).toBeGreaterThan(0);
  for (const file of routes) {
    const source = readFileSync(file, "utf8");
    const exports = source.match(/^export (?:async function |function |const )?(?:GET|POST|PATCH|DELETE|PUT|HEAD|OPTIONS)\b.*$/gm);
    expect(exports, file).toBeTruthy();
    for (const line of exports ?? []) {
      expect(line, file).toMatch(/ = withRateLimit\("/);
    }
  }
});
