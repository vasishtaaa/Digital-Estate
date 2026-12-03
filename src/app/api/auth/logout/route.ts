import { jsonOk } from "@/lib/api/http";
import { logoutCurrentSession } from "@/lib/services/auth";

export async function POST() {
  await logoutCurrentSession();
  return jsonOk({ ok: true });
}
