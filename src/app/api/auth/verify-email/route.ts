import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  parseBodyWithSchema,
} from "@/lib/api/http";
import { verifyEmailToken } from "@/lib/services/auth";

const verifySchema = z.object({
  token: z.string().trim().min(10, "Token is required"),
});

export async function GET(req: NextRequest) {
  const limited = enforceRateLimit(req, "auth:verify-email", 20, 60_000);
  if (limited) return limited;

  const token = req.nextUrl.searchParams.get("token");
  if (!token) {
    return jsonError("Verification token is missing.", 400);
  }
  const ok = await verifyEmailToken(token);
  if (!ok) {
    return NextResponse.redirect(new URL("/login?verified=invalid", req.url));
  }
  return NextResponse.redirect(new URL("/dashboard/settings?verified=1", req.url));
}

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, "auth:verify-email", 20, 60_000);
  if (limited) return limited;

  const parsed = await parseBodyWithSchema(req, verifySchema);
  if (!parsed.ok) return parsed.response;

  const ok = await verifyEmailToken(parsed.data.token);
  if (!ok) return jsonError("Invalid or expired verification token.", 400);
  return jsonOk({ verified: true });
}
