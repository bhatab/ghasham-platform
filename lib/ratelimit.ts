import { redisAdapter } from "@/lib/redis";
import { Ratelimit } from "@upstash/ratelimit";
import type { Redis } from "@upstash/redis";

const rateLimitRedis = redisAdapter as unknown as Redis;

export const authRateLimit = new Ratelimit({
  redis: rateLimitRedis,
  limiter: Ratelimit.slidingWindow(20, "5 m"),
  analytics: false,
  prefix: "ratelimit:auth",
});

export const otpRateLimit = new Ratelimit({
  redis: rateLimitRedis,
  limiter: Ratelimit.slidingWindow(1, "2 m"),
  analytics: false,
  prefix: "ratelimit:otp",
});

export const sallaRateLimit = new Ratelimit({
  redis: rateLimitRedis,
  limiter: Ratelimit.slidingWindow(2, "24 h"),
  analytics: false,
  prefix: "ratelimit:salla",
});
