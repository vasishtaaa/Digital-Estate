import { NextRequest } from "next/server";
import { jsonOk, verifyCsrfOrigin } from "@/lib/api/http";
import { logoutCurrentSession } from "@/lib/services/auth";

export async function POST(req: NextRequest) {
  const csrfBlocked = verifyCsrfOrigin(req);
  if (csrfBlocked) return csrfBlocked;

  await logoutCurrentSession();
  return jsonOk({ ok: true });
}
