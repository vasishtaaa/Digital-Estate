import { jsonError, jsonOk, withRateLimit } from "@/lib/api/http";
import { NextRequest, NextResponse } from "next/server";
import { getAppUrl } from "@/lib/config";
import { verifyEmailToken } from "@/lib/services/auth";

const validToken = (token: unknown): token is string => typeof token === "string" && /^[A-Za-z0-9_-]{32}$/.test(token);

export const GET = withRateLimit("public.read", async (_session, req: NextRequest) => {
  const token = req.nextUrl.searchParams.get("token");
  if (!validToken(token)) return jsonError("Invalid verification link.", 400);
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Confirm your email | Digital Estate</title></head>
    <body><main><h1>Confirm your Digital Estate email</h1>
    <form method="post" action="/api/auth/verify-email"><input type="hidden" name="token" value="${token}">
    <button type="submit">Confirm email address</button></form></main></body></html>`, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" },
  });
});

export const POST = withRateLimit("public.write", async (_session, req: NextRequest) => {
  const form = req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded");
  const token = form ? (await req.formData().catch(() => null))?.get("token") : (await req.json().catch(() => null))?.token;
  const verified = validToken(token) && await verifyEmailToken(token);
  if (form) {
    const path = verified ? "/dashboard/settings?verified=1" : "/login?verified=invalid";
    return NextResponse.redirect(new URL(path, getAppUrl()), 303);
  }
  return verified ? jsonOk({ verified: true }) : jsonError("Invalid or expired verification token.", 400);
});
