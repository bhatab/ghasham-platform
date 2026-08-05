import { redisAdapter } from "@/lib/redis";
import { Ratelimit } from "@upstash/ratelimit";

export const authRateLimit = new Ratelimit({
  redis: redisAdapter as any,
  limiter: Ratelimit.slidingWindow(100, "5 m"),
  analytics: false,
  prefix: "ratelimit:auth",
});

export const otpRateLimit = new Ratelimit({
  redis: redisAdapter as any,
  limiter: Ratelimit.slidingWindow(1, "2 m"),
  analytics: false,
  prefix: "ratelimit:otp",
});

export const sallaRateLimit = new Ratelimit({
  redis: redisAdapter as any,
  limiter: Ratelimit.slidingWindow(2, "24 h"),
  analytics: false,
  prefix: "ratelimit:salla",
});
