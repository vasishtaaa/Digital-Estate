export function register() {
  if (process.env.NODE_ENV === "production" && !process.env.CRON_SECRET?.trim()) {
    throw new Error("CRON_SECRET must be configured before starting Digital Estate.");
  }
}
