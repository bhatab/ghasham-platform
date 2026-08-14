import Redis from "ioredis";

/**
 * Redis is an optional acceleration layer. Authentication and registration
 * must keep working when Redis is unavailable, so callers should use the safe
 * helpers below or wrap failures explicitly.
 */
export const redisClient = new Redis(
  process.env.REDIS_URL || "redis://127.0.0.1:6379",
  {
    lazyConnect: true,
    connectTimeout: 2_000,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false,
    retryStrategy: (attempt) =>
      process.env.NODE_ENV === "production" && attempt <= 2
        ? Math.min(attempt * 250, 500)
        : null,
  },
);

let warned = false;
redisClient.on("error", (error) => {
  if (process.env.NODE_ENV === "development" && !warned) {
    warned = true;
    console.warn(`[redis] unavailable; using resilient fallbacks: ${error.message}`);
  }
});

export async function safeRedisGet(key: string): Promise<string | null> {
  try {
    return await redisClient.get(key);
  } catch {
    return null;
  }
}

export async function safeRedisSet(
  key: string,
  value: string,
  ttlSeconds?: number,
): Promise<boolean> {
  try {
    if (ttlSeconds) await redisClient.set(key, value, "EX", ttlSeconds);
    else await redisClient.set(key, value);
    return true;
  } catch {
    return false;
  }
}

export async function safeRedisDel(key: string): Promise<boolean> {
  try {
    await redisClient.del(key);
    return true;
  } catch {
    return false;
  }
}

type RedisArgument = string | number | Buffer;

/** Compatibility adapter used only by the Upstash rate-limit algorithm. */
export const redisAdapter = {
  sadd: async (key: string, ...members: string[]) =>
    await redisClient.sadd(key, ...members),
  eval: async (script: string, keys: string[], args: RedisArgument[]) =>
    await redisClient.eval(script, keys.length, ...keys, ...args),
  evalsha: async (sha: string, keys: string[], args: RedisArgument[]) =>
    await redisClient.evalsha(sha, keys.length, ...keys, ...args),
};
