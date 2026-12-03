import { NextRequest, NextResponse } from "next/server";
import { jsonError, jsonOk } from "@/lib/api/http";
import { verifyEmailToken } from "@/lib/services/auth";

export async function GET(req: NextRequest) {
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
  const body = (await req.json().catch(() => null)) as { token?: string } | null;
  if (!body?.token) return jsonError("Token is required.", 400);
  const ok = await verifyEmailToken(body.token);
  if (!ok) return jsonError("Invalid or expired verification token.", 400);
  return jsonOk({ verified: true });
}
