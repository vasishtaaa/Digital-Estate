import { NextRequest, NextResponse } from "next/server";
import type { ZodType } from "zod";
import { getAppUrl } from "@/lib/config";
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

/**
 * CSRF protection for mutating endpoints: when a browser sends an Origin or
 * Referer header, verify it matches the current host or configured app URL.
 */
export function verifyCsrfOrigin(req: NextRequest): NextResponse | null {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  const originHeader = req.headers.get("origin");
  const refererHeader = req.headers.get("referer");
  const candidate = originHeader || refererHeader;
  if (!candidate) {
    return null;
  }

  let candidateOrigin: string;
  try {
    candidateOrigin = new URL(candidate).origin;
  } catch {
    return jsonError("Forbidden: Invalid request origin.", 403);
  }

  const allowedOrigins = new Set<string>();
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") || req.nextUrl.protocol.replace(":", "") || "http";
  if (host) {
    allowedOrigins.add(`${proto}://${host}`);
    allowedOrigins.add(`http://${host}`);
    allowedOrigins.add(`https://${host}`);
  }
  try {
    allowedOrigins.add(new URL(getAppUrl()).origin);
  } catch {
    // ignore malformed NEXT_PUBLIC_APP_URL
  }

  if (!allowedOrigins.has(candidateOrigin)) {
    return jsonError("Forbidden: Cross-site request origin rejected.", 403);
  }
  return null;
}

export async function parseBodyWithSchema<T>(
  req: NextRequest,
  schema: ZodType<T>
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  const csrfBlocked = verifyCsrfOrigin(req);
  if (csrfBlocked) {
    return { ok: false, response: csrfBlocked };
  }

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
