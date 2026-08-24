import { Ratelimit } from "@upstash/ratelimit";
import type { Redis } from "@upstash/redis";

import { redisAdapter } from "@/lib/redis";

const rateLimitRedis = redisAdapter as unknown as Redis;

type Decision = {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
};

const localBuckets = new Map<string, number[]>();
const warnedFallbacks = new Set<string>();

function localLimit(key: string, limit: number, windowMs: number): Decision {
  const now = Date.now();
  const cutoff = now - windowMs;
  const current = (localBuckets.get(key) ?? []).filter((timestamp) => timestamp > cutoff);
  const success = current.length < limit;
  if (success) current.push(now);
  localBuckets.set(key, current);

  if (localBuckets.size > 5_000) {
    for (const [bucketKey, timestamps] of localBuckets) {
      if (!timestamps.some((timestamp) => timestamp > cutoff)) localBuckets.delete(bucketKey);
      if (localBuckets.size <= 4_000) break;
    }
  }

  return {
    success,
    limit,
    remaining: Math.max(0, limit - current.length),
    reset: (current[0] ?? now) + windowMs,
  };
}

function resilientLimiter({
  prefix,
  limit,
  window,
  windowMs,
}: {
  prefix: string;
  limit: number;
  window: Parameters<typeof Ratelimit.slidingWindow>[1];
  windowMs: number;
}) {
  const remote = new Ratelimit({
    redis: rateLimitRedis,
    limiter: Ratelimit.slidingWindow(limit, window),
    analytics: false,
    prefix,
  });

  return {
    async limit(identifier: string): Promise<Decision> {
      try {
        const result = await remote.limit(identifier);
        return {
          success: result.success,
          limit: result.limit,
          remaining: result.remaining,
          reset: result.reset,
        };
      } catch (error) {
        if (process.env.NODE_ENV === "development" && !warnedFallbacks.has(prefix)) {
          warnedFallbacks.add(prefix);
          console.warn(`[ratelimit] Redis unavailable for ${prefix}; using in-memory fallback.`, error instanceof Error ? error.message : error);
        }
        return localLimit(`${prefix}:${identifier}`, limit, windowMs);
      }
    },
  };
}

export const authRateLimit = resilientLimiter({
  prefix: "ratelimit:auth",
  limit: 20,
  window: "5 m",
  windowMs: 5 * 60 * 1_000,
});

export const otpRateLimit = resilientLimiter({
  prefix: "ratelimit:otp",
  limit: 1,
  window: "2 m",
  windowMs: 2 * 60 * 1_000,
});

export const sallaRateLimit = resilientLimiter({
  prefix: "ratelimit:salla",
  limit: 2,
  window: "24 h",
  windowMs: 24 * 60 * 60 * 1_000,
});

export const testCreateRateLimit = resilientLimiter({
  prefix: "ratelimit:test-create",
  limit: 30,
  window: "5 m",
  windowMs: 5 * 60 * 1_000,
});

export const testAnswerRateLimit = resilientLimiter({
  prefix: "ratelimit:test-answer",
  limit: 120,
  window: "1 m",
  windowMs: 60 * 1_000,
});
