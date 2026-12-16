import { afterEach, describe, expect, it, vi } from "vitest";

describe("Vercel safety check scheduling", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    { environment: "production", scheduler: undefined, native: false },
    { environment: "production", scheduler: "vercel", native: true },
    { environment: "preview", scheduler: "vercel", native: false },
  ])("configures $environment with scheduler $scheduler", async ({ environment, scheduler, native }) => {
    vi.resetModules();
    vi.stubEnv("VERCEL_ENV", environment);
    vi.stubEnv("CHECKIN_SCHEDULER", scheduler);

    const { config } = await import("../../vercel");

    expect(config.crons).toEqual(native ? [{ path: "/api/cron/checkins", schedule: "0 * * * *" }] : []);
  });
});
