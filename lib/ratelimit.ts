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
  fallback = "local",
}: {
  prefix: string;
  limit: number;
  window: Parameters<typeof Ratelimit.slidingWindow>[1];
  windowMs: number;
  fallback?: "local" | "deny";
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
        if (!warnedFallbacks.has(prefix)) {
          warnedFallbacks.add(prefix);
          console.warn(
            `[ratelimit] Redis unavailable for ${prefix}; ${fallback === "deny" ? "denying requests" : "using in-memory fallback"}.`,
            error instanceof Error ? error.message : error,
          );
        }
        if (fallback === "deny") {
          return {
            success: false,
            limit,
            remaining: 0,
            reset: Date.now() + windowMs,
          };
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
  fallback: "deny",
});

export const otpRateLimit = resilientLimiter({
  prefix: "ratelimit:otp",
  limit: 1,
  window: "2 m",
  windowMs: 2 * 60 * 1_000,
  fallback: "deny",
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

export const freeTestRateLimit = resilientLimiter({
  prefix: "ratelimit:free-test",
  limit: 60,
  window: "5 m",
  windowMs: 5 * 60 * 1_000,
});

export const testAnswerRateLimit = resilientLimiter({
  prefix: "ratelimit:test-answer",
  limit: 120,
  window: "1 m",
  windowMs: 60 * 1_000,
});
export const errorReportRateLimit = resilientLimiter({
  prefix: "ratelimit:error-report",
  limit: 12,
  window: "1 m",
  windowMs: 60 * 1_000,
});


export const testMutationRateLimit = resilientLimiter({
  prefix: "ratelimit:test-mutation",
  limit: 60,
  window: "1 m",
  windowMs: 60 * 1_000,
});

export const reviewBoxRateLimit = resilientLimiter({
  prefix: "ratelimit:review-box",
  limit: 60,
  window: "1 m",
  windowMs: 60 * 1_000,
});

export const bookDownloadRateLimit = resilientLimiter({
  prefix: "ratelimit:book-download",
  limit: 30,
  window: "5 m",
  windowMs: 5 * 60 * 1_000,
});

export const paperPdfDownloadRateLimit = resilientLimiter({
  prefix: "ratelimit:paper-pdf-download",
  limit: 30,
  window: "5 m",
  windowMs: 5 * 60 * 1_000,
});

export const webhookRateLimit = resilientLimiter({
  prefix: "ratelimit:webhook",
  limit: 180,
  window: "1 m",
  windowMs: 60 * 1_000,
});

function boundedEnvLimit(name: string, fallback: number, min: number, max: number) {
  const parsed = Number(process.env[name]);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

export const testCoachRateLimit = resilientLimiter({
  prefix: "ratelimit:test-coach",
  limit: boundedEnvLimit("AI_TEST_COACH_PER_MINUTE", 8, 1, 30),
  window: "1 m",
  windowMs: 60 * 1_000,
  fallback: "deny",
});

export const testCoachIpRateLimit = resilientLimiter({
  prefix: "ratelimit:test-coach-ip",
  limit: boundedEnvLimit("AI_TEST_COACH_IP_PER_MINUTE", 30, 5, 120),
  window: "1 m",
  windowMs: 60 * 1_000,
  fallback: "deny",
});

export const testCoachDailyRateLimit = resilientLimiter({
  prefix: "ratelimit:test-coach-daily",
  limit: boundedEnvLimit("AI_TEST_COACH_PER_DAY", 80, 10, 300),
  window: "24 h",
  windowMs: 24 * 60 * 60 * 1_000,
  fallback: "deny",
});


export const toolsAiRateLimit = resilientLimiter({
  prefix: "ratelimit:tools-ai",
  limit: boundedEnvLimit("AI_TOOLS_PER_MINUTE", 4, 1, 12),
  window: "1 m",
  windowMs: 60 * 1_000,
  fallback: "deny",
});

export const toolsAiDailyRateLimit = resilientLimiter({
  prefix: "ratelimit:tools-ai-daily",
  limit: boundedEnvLimit("AI_TOOLS_PER_DAY", 30, 5, 120),
  window: "24 h",
  windowMs: 24 * 60 * 60 * 1_000,
  fallback: "deny",
});

export const toolsAiIpRateLimit = resilientLimiter({
  prefix: "ratelimit:tools-ai-ip",
  limit: boundedEnvLimit("AI_TOOLS_IP_PER_MINUTE", 18, 4, 60),
  window: "1 m",
  windowMs: 60 * 1_000,
  fallback: "deny",
});

// These shared limits apply across every AI surface, so moving between the
// exam tutor and study tools cannot multiply a student's request allowance.
export const aiAccountRateLimit = resilientLimiter({
  prefix: "ratelimit:ai-account",
  limit: boundedEnvLimit("AI_ACCOUNT_PER_MINUTE", 8, 1, 30),
  window: "1 m",
  windowMs: 60 * 1_000,
  fallback: "deny",
});

export const aiAccountDailyRateLimit = resilientLimiter({
  prefix: "ratelimit:ai-account-daily",
  limit: boundedEnvLimit("AI_ACCOUNT_PER_DAY", 100, 10, 500),
  window: "24 h",
  windowMs: 24 * 60 * 60 * 1_000,
  fallback: "deny",
});


export const lessonQuestionRateLimit = resilientLimiter({
  prefix: "ratelimit:lesson-question",
  limit: 3,
  window: "10 m",
  windowMs: 10 * 60 * 1_000,
});

export const lessonQuestionAccountRateLimit = resilientLimiter({
  prefix: "ratelimit:lesson-question-account",
  limit: 10,
  window: "10 m",
  windowMs: 10 * 60 * 1_000,
});

export const toolsSearchRateLimit = resilientLimiter({
  prefix: "ratelimit:tools-search",
  limit: boundedEnvLimit("TOOLS_SEARCH_PER_MINUTE", 45, 10, 120),
  window: "1 m",
  windowMs: 60 * 1_000,
});
