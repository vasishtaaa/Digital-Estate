const useVercelCron = process.env.VERCEL_ENV === "production" && process.env.CHECKIN_SCHEDULER === "vercel";

export const config = {
  crons: useVercelCron ? [{ path: "/api/cron/checkins", schedule: "0 * * * *" }] : [],
};
