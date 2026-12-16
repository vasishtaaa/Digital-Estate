import { jsonOk, withRateLimit } from "@/lib/api/http";
import { logoutCurrentSession } from "@/lib/services/auth";

export const POST = withRateLimit("public.write", async () => {
  await logoutCurrentSession();
  return jsonOk({ ok: true });
});
