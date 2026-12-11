const production = process.env.VERCEL_ENV === "production";

export const config = {
  crons: production ? [{ path: "/api/cron/checkins", schedule: "0 * * * *" }] : [],
};
