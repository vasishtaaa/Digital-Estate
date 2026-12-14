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
