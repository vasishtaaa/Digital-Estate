import { jsonOk, withRateLimit } from "@/lib/api/http";
import { retryCriticalNotifications } from "@/lib/services/notifications";
import { createHash, timingSafeEqual } from "node:crypto";
import { runCheckinSweep } from "@/lib/services/checkin-scheduler";
import { rateLimiter } from "@/lib/security/rate-limit";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

async function sweep(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return new Response(null, { status: 503 });
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest("Bearer " + secret))) {
    return new Response(null, { status: 401 });
  }
  try {
    await rateLimiter().cleanup();
    await retryCriticalNotifications();
    return jsonOk(await runCheckinSweep());
  } catch {
    return Response.json({ error: "Check-in sweep incomplete" }, { status: 500 });
  }
}

export const GET = withRateLimit("cron", (_session, request: Request) => sweep(request));
export const POST = withRateLimit("cron", (_session, request: Request) => sweep(request));
