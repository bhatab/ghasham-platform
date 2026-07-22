import Redis from "ioredis";

// إنشاء الاتصال بسيرفر Redis
export const redisClient = new Redis(
  process.env.REDIS_URL || "redis://192.168.64.7:6379",
);

// محوّل التوافقية لـ Upstash Ratelimit
export const redisAdapter = {
  sadd: async (key: string, ...members: any[]) =>
    await redisClient.sadd(key, ...members),

  eval: async (script: string, keys: string[], args: any[]) => {
    return await redisClient.eval(script, keys.length, ...keys, ...args);
  },

  evalsha: async (sha: string, keys: string[], args: any[]) => {
    return await redisClient.evalsha(sha, keys.length, ...keys, ...args);
  },
};
