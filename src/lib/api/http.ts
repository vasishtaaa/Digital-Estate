import { NextRequest, NextResponse } from "next/server";
import { AppError } from "../errors";
import { randomUUID } from "node:crypto";
import { z, type ZodType } from "zod";
import { getCurrentSession } from "@/lib/services/auth";
import { getClientIp } from "./client-ip";
import { limitKey, rateLimiter } from "@/lib/security/rate-limit";
import type { Profile } from "@/types/database";

const privateFields = new Set([
  "storage_path", "storage_bucket", "iv", "auth_tag", "token_hash", "mfa_secret_encrypted",
  "password_hash", "password_salt", "salt", "encryption_iv", "encryption_auth_tag", "encryption_key_id",
  "body_iv", "body_auth_tag", "body_key_id", "encrypted_body", "attachment_storage_path",
  "attachment_iv", "attachment_key_id", "attachment_auth_tag",
]);

export function jsonOk<T>(data: T, status = 200) {
  const body = JSON.stringify(data, (key, value) => privateFields.has(key) ? undefined : value);
  return new NextResponse(body, { status, headers: { "Content-Type": "application/json" } });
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

export function toErrorResponse(error: unknown) {
  if (error instanceof AppError) return jsonError(error.message, error.status);
  const requestId = randomUUID();
  console.error("Unhandled API error", { requestId, type: error instanceof Error ? error.name : typeof error });
  return NextResponse.json({ error: "Something went wrong.", requestId }, { status: 500 });
}

const routeId = z.uuid();
export function parseUuidParam(value: string) {
  return routeId.safeParse(value).success ? null : jsonError("Invalid identifier.", 400);
}

const minute = 60_000;
const hour = 60 * minute;
const policies = {
  "default.read": [600, minute],
  "default.write": [120, minute],
  "request.submit": [5, hour],
  report: [5, hour],
  vote: [30, hour],
  invite: [20, hour],
  upload: [20, minute],
  download: [30, minute],
  mfa: [5, 5 * minute],
  "public.read": [600, minute],
  "public.write": [120, minute],
  "auth.login": [10, 15 * minute],
  "auth.forgot": [10, 15 * minute],
  "auth.register": [10, minute],
  "auth.confirm": [10, 15 * minute],
  "auth.reset": [10, minute],
  "emergency-card:public": [30, minute],
  cron: [120, minute],
} as const;

type Policy = keyof typeof policies;
type PublicPolicy = Extract<Policy, `public.${string}` | `auth.${string}` | "emergency-card:public" | "cron">;
type Session = NonNullable<Awaited<ReturnType<typeof getCurrentSession>>>;

function byIp(name: Policy): name is PublicPolicy {
  return name.startsWith("public.") || name.startsWith("auth.") || name === "cron" || name === "emergency-card:public";
}

export function withRateLimit<P extends Policy, Args extends unknown[]>(
  name: P,
  handler: (session: P extends PublicPolicy ? null : Session, ...args: Args) => Response | Promise<Response>
) {
  return async (...args: Args): Promise<Response> => {
    const [max, windowMs] = policies[name];
    let session: Session | null = null;
    let identity: string;
    if (byIp(name)) {
      const request = args[0];
      if (!(request instanceof Request)) return jsonError("Request required.", 400);
      identity = getClientIp(request.headers);
    } else {
      const auth = await requireApiAuth();
      if (auth instanceof Response) return auth;
      session = auth;
      identity = auth.user.id;
    }
    const bucket = name === "mfa" ? "api:mfa" : name;
    const limited = await enforceIdentityLimit(bucket, identity, max, windowMs);
    if (limited) return limited;
    return handler(session as P extends PublicPolicy ? null : Session, ...args);
  };
}
