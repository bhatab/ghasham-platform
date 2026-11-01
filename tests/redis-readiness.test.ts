import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = process.cwd();
const source = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

test("Redis commands wait for a READY connection before issuing commands", () => {
  const redis = source("lib/redis.ts");
  assert.match(redis, /export async function ensureRedisReady\(\)/);
  assert.match(redis, /await redisClient\.connect\(\)/);
  assert.match(redis, /sadd:[\s\S]*await ensureRedisReady\(\)[\s\S]*redisClient\.sadd/);
  assert.match(redis, /eval:[\s\S]*await ensureRedisReady\(\)[\s\S]*redisClient\.eval/);
  assert.match(redis, /evalsha:[\s\S]*await ensureRedisReady\(\)[\s\S]*redisClient\.evalsha/);
});

test("AI coach rate limits remain strict and fail closed", () => {
  const limits = source("lib/ratelimit.ts");
  for (const prefix of ["ratelimit:test-coach", "ratelimit:test-coach-ip", "ratelimit:test-coach-daily"]) {
    const start = limits.indexOf(`prefix: "${prefix}"`);
    assert.ok(start >= 0, `missing ${prefix}`);
    const end = limits.indexOf("});", start);
    const block = limits.slice(start, end);
    assert.match(block, /fallback: "deny"/);
  }
  assert.doesNotMatch(limits, /testCoachFallbackPolicy/);
});
