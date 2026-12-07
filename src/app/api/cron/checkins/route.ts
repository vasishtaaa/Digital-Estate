import { retryCriticalNotifications } from "@/lib/services/notifications";
import { createHash, timingSafeEqual } from "node:crypto";
import { runCheckinSweep } from "@/lib/services/checkin-scheduler";
import { rateLimiter } from "@/lib/security/rate-limit";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return new Response(null, { status: 503 });
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest("Bearer " + secret))) {
    return new Response(null, { status: 401 });
  }
  try {
    await rateLimiter().cleanup();
    await retryCriticalNotifications();
    return Response.json(await runCheckinSweep());
  } catch {
    return Response.json({ error: "Check-in sweep incomplete" }, { status: 500 });
  }
}

export const POST = GET;
