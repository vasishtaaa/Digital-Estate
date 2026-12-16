import { defineConfig, devices } from "@playwright/test";
import { demoFixturePassword } from "./tests/e2e/demo-fixture";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  snapshotPathTemplate: "{testDir}/{testFilePath}-snapshots/{arg}{ext}",
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "on-first-retry",
    channel: "chrome",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: "chrome" },
    },
  ],
  webServer: {
    env: {
      DIGITALESTATE_NEXT_DIST: ".next-e2e",
      ENABLE_DEMO_MODE: "true",
      DEMO_PASSWORD: demoFixturePassword,
      NEXT_PUBLIC_SUPABASE_URL: "http://localhost",
      DIGITALESTATE_DB_PATH: "test-results/workflow.db",
      DIGITALESTATE_STORAGE_PATH: "test-results/storage",
    },
    command: "npm run dev -- --port 3100 --hostname 127.0.0.1",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
