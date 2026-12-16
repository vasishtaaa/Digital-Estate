import { createHash } from "node:crypto";
import { isSupabaseConfigured } from "@/lib/config";
import { getLocalDb } from "@/lib/db/local-db";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

interface BucketEntry {
  timestamps: number[];
  expiresAt: number;
}

const store = new Map<string, BucketEntry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - windowMs;
  const entry = store.get(key) ?? { timestamps: [], expiresAt: 0 };
  entry.timestamps = entry.timestamps.filter((t) => t > windowStart);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(key, entry);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  entry.timestamps.push(now);
  entry.expiresAt = now + windowMs;
  store.set(key, entry);

  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      if (v.expiresAt <= now) {
        store.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitForTests(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const k of store.keys()) {
    if (k.startsWith(prefix)) store.delete(k);
  }
}

export interface RateLimiter {
  check(key: string, max: number, windowMs: number): Promise<Pick<RateLimitResult, "allowed" | "retryAfterSeconds">>;
  cleanup(now?: number): Promise<void>;
}

const memory: RateLimiter = {
  async check(key, max, windowMs) { return checkRateLimit(key, max, windowMs); },
  async cleanup(now = Date.now()) {
    for (const [key, entry] of store) if (entry.expiresAt <= now) store.delete(key);
  },
};

export class PersistentRateLimiter implements RateLimiter {
  async check(key: string, max: number, windowMs: number) {
    if (isSupabaseConfigured()) {
      const { data, error } = await createSupabaseAdminClient().rpc("check_rate_limit", {
        p_key: key, p_max: max, p_window_seconds: Math.ceil(windowMs / 1000),
      });
      if (error || !data?.[0]) throw new Error("Rate limit check unavailable.");
      return { allowed: data[0].allowed === true, retryAfterSeconds: Number(data[0].retry_after_seconds) };
    }
    const now = Date.now();
    const row = getLocalDb().prepare(`INSERT INTO rate_limits (key,window_start,count) VALUES (?,?,1)
      ON CONFLICT(key) DO UPDATE SET
        count=CASE WHEN window_start<=? THEN 1 ELSE count+1 END,
        window_start=CASE WHEN window_start<=? THEN excluded.window_start ELSE window_start END
      RETURNING count,window_start`).get(key, now, now-windowMs, now-windowMs)!;
    const allowed = Number(row.count) <= max;
    return { allowed, retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil((Number(row.window_start)+windowMs-now)/1000)) };
  }

  async cleanup(now = Date.now()) {
    const cutoff = now - 86400000;
    if (isSupabaseConfigured()) {
      const { error } = await createSupabaseAdminClient().from("rate_limits").delete().lt("window_start", new Date(cutoff).toISOString());
      if (error) throw new Error("Rate limit cleanup unavailable.");
    } else {
      getLocalDb().prepare("DELETE FROM rate_limits WHERE window_start < ?").run(cutoff);
    }
  }
}

const persistent = new PersistentRateLimiter();
export function rateLimiter(): RateLimiter {
  return process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test" ? memory : persistent;
}

export function limitKey(bucket: string, identity: string) {
  return bucket + ":" + createHash("sha256").update(identity.trim().toLowerCase()).digest("hex");
}
