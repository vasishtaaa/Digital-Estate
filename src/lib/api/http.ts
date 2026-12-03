import { NextRequest, NextResponse } from "next/server";
import type { ZodType } from "zod";
import { getCurrentSession } from "@/lib/services/auth";
import { checkRateLimit } from "@/lib/security/rate-limit";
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

export function getClientIpFromRequest(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "127.0.0.1"
  );
}

export function enforceRateLimit(
  req: NextRequest,
  bucket: string,
  maxRequests: number,
  windowMs: number
): NextResponse | null {
  const ip = getClientIpFromRequest(req);
  const res = checkRateLimit(`${bucket}:${ip}`, maxRequests, windowMs);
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
  if (/already exists|duplicate/i.test(msg)) return 409;
  if (/rate limit|locked/i.test(msg)) return 429;
  return 400;
}
