import { NextRequest, NextResponse } from "next/server";
import type { ZodType } from "zod";
import { getCurrentSession } from "@/lib/services/auth";
import { getClientIp } from "./client-ip";
import { limitKey, rateLimiter } from "@/lib/security/rate-limit";
import type { Profile } from "@/types/database";

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    details ? { error: message, details } : { error: message },
    { status }
  );
}

export function enforceRateLimit(req: NextRequest, bucket: string, max: number, windowMs: number) {
  return enforceIdentityLimit(bucket, getClientIp(req.headers), max, windowMs);
}

export async function enforceIdentityLimit(bucket: string, identity: string, max: number, windowMs: number) {
  const res = await rateLimiter().check(limitKey(bucket, identity), max, windowMs);
  if (!res.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait before trying again." },
      {
        status: 429,
        headers: { "Retry-After": String(res.retryAfterSeconds) },
      }
    );
  }
  return null;
}

export async function requireApiAuth(): Promise<
  { user: Profile; sessionId: string } | NextResponse
> {
  const session = await getCurrentSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }
  return session;
}

export async function parseBodyWithSchema<T>(
  req: NextRequest,
  schema: ZodType<T>
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, response: jsonError("Invalid JSON request body.", 400) };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      response: jsonError(
        firstIssue?.message || "Validation failed.",
        400,
        parsed.error.issues
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

export function mapServiceErrorToStatus(err: unknown): number {
  const msg = err instanceof Error ? err.message : "";
  if (/forbidden|unauthorized|self-verification/i.test(msg)) return 403;
  if (/not found/i.test(msg)) return 404;
  if (/already exists|already open|duplicate/i.test(msg)) return 409;
  if (/rate limit|locked/i.test(msg)) return 429;
  return 400;
}
