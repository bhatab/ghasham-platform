import Redis from "ioredis";

type RedisArgument = string | number | Buffer;

// إنشاء الاتصال بسيرفر Redis
export const redisClient = new Redis(
  process.env.REDIS_URL || "redis://127.0.0.1:6379",
  {
    lazyConnect: true,
    connectTimeout: 5_000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: (attempt) =>
      process.env.NODE_ENV === "production" && attempt <= 3
        ? Math.min(attempt * 250, 1_000)
        : null,
  },
);

// Register a listener so infrastructure outages are handled by callers rather
// than surfacing as Node.js "unhandled error event" process noise.
redisClient.on("error", (error) => {
  if (process.env.NODE_ENV === "development") {
    console.warn("Redis connection unavailable:", error.message);
  }
});

// محوّل التوافقية لـ Upstash Ratelimit
export const redisAdapter = {
  sadd: async (key: string, ...members: string[]) =>
    await redisClient.sadd(key, ...members),

  eval: async (script: string, keys: string[], args: RedisArgument[]) => {
    return await redisClient.eval(script, keys.length, ...keys, ...args);
  },

  evalsha: async (sha: string, keys: string[], args: RedisArgument[]) => {
    return await redisClient.evalsha(sha, keys.length, ...keys, ...args);
  },
};
