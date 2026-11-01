import Redis from "ioredis";

/**
 * Shared Redis client for distributed rate limits and caches.
 *
 * lazyConnect + enableOfflineQueue=false is intentional: callers never build
 * an offline command queue. Every exported helper explicitly waits until the
 * real Redis connection reaches READY before issuing a command.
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

const REDIS_READY_TIMEOUT_MS = 3_000;
let readinessPromise: Promise<void> | null = null;
let warned = false;

redisClient.on("ready", () => {
  warned = false;
  if (process.env.NODE_ENV === "development") console.info("[redis] ready");
});

redisClient.on("error", (error) => {
  if (process.env.NODE_ENV === "development" && !warned) {
    warned = true;
    console.warn(`[redis] connection error: ${error.message}`);
  }
});

function waitForRedisReady(): Promise<void> {
  if (redisClient.status === "ready") return Promise.resolve();

  return new Promise<void>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      redisClient.off("ready", onReady);
      redisClient.off("error", onError);
      redisClient.off("end", onEnd);
    };

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve();
    };

    const onReady = () => finish();
    const onError = (error: Error) => finish(error);
    const onEnd = () => finish(new Error("Redis connection ended before becoming ready"));
    const timer = setTimeout(
      () => finish(new Error(`Redis did not become ready within ${REDIS_READY_TIMEOUT_MS}ms`)),
      REDIS_READY_TIMEOUT_MS,
    );

    redisClient.once("ready", onReady);
    redisClient.once("error", onError);
    redisClient.once("end", onEnd);

    if (redisClient.status === "ready") finish();
  });
}

/** Wait for a real writable Redis connection. Concurrent callers share it. */
export async function ensureRedisReady(): Promise<void> {
  if (redisClient.status === "ready") return;

  if (!readinessPromise) {
    readinessPromise = (async () => {
      const status = redisClient.status;
      if (status === "wait" || status === "end") {
        await redisClient.connect();
        return;
      }
      await waitForRedisReady();
    })().finally(() => {
      readinessPromise = null;
    });
  }

  await readinessPromise;
}

export async function safeRedisGet(key: string): Promise<string | null> {
  try {
    await ensureRedisReady();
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
    await ensureRedisReady();
    if (ttlSeconds) await redisClient.set(key, value, "EX", ttlSeconds);
    else await redisClient.set(key, value);
    return true;
  } catch {
    return false;
  }
}

export async function safeRedisDel(key: string): Promise<boolean> {
  try {
    await ensureRedisReady();
    await redisClient.del(key);
    return true;
  } catch {
    return false;
  }
}

type RedisArgument = string | number | Buffer;

/** Compatibility adapter used by the Upstash rate-limit algorithm. */
export const redisAdapter = {
  sadd: async (key: string, ...members: string[]) => {
    await ensureRedisReady();
    return await redisClient.sadd(key, ...members);
  },
  eval: async (script: string, keys: string[], args: RedisArgument[]) => {
    await ensureRedisReady();
    return await redisClient.eval(script, keys.length, ...keys, ...args);
  },
  evalsha: async (sha: string, keys: string[], args: RedisArgument[]) => {
    await ensureRedisReady();
    return await redisClient.evalsha(sha, keys.length, ...keys, ...args);
  },
};
