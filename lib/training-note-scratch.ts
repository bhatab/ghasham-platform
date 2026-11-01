import "server-only";

import { deflateRawSync, inflateRawSync } from "node:zlib";

import { ensureRedisReady, redisClient } from "@/lib/redis";

const SCRATCH_PREFIX = "gh:training-notes:v2:";
const SIZE_HASH_KEY = "gh:training-notes:v2:sizes";
const EXPIRY_ZSET_KEY = "gh:training-notes:v2:expiries";
const TOTAL_BYTES_KEY = "gh:training-notes:v2:bytes";

export const TRAINING_NOTE_TTL_SECONDS = 30 * 24 * 60 * 60;
export const TRAINING_NOTE_MAX_RAW_QUESTION_BYTES = 64_000;
export const TRAINING_NOTE_MAX_COMPRESSED_TEST_BYTES = 64 * 1024;
// Keep the compressed note payload itself below 3 GiB. This intentionally leaves
// generous headroom for Redis key/hash/zset overhead so the complete scratch
// namespace stays comfortably below the requested 5 GiB ceiling at very large scale.
export const TRAINING_NOTE_GLOBAL_PAYLOAD_BUDGET_BYTES = 3 * 1024 * 1024 * 1024;

const CLEANUP_BATCH = 512;

type ScratchDocument = { v: 1; q: Record<string, string> };

export class TrainingNoteStorageLimitError extends Error {
  constructor(message = "TRAINING_NOTE_STORAGE_LIMIT") {
    super(message);
    this.name = "TrainingNoteStorageLimitError";
  }
}

function dataKey(testId: string) {
  return `${SCRATCH_PREFIX}${testId}`;
}

function emptyDocument(): ScratchDocument {
  return { v: 1, q: {} };
}

function decodeDocument(value: string | null): ScratchDocument {
  if (!value) return emptyDocument();
  try {
    const inflated = inflateRawSync(Buffer.from(value, "base64")).toString("utf8");
    const parsed = JSON.parse(inflated) as Partial<ScratchDocument>;
    if (parsed.v !== 1 || !parsed.q || typeof parsed.q !== "object" || Array.isArray(parsed.q)) return emptyDocument();
    const q: Record<string, string> = {};
    for (const [questionId, note] of Object.entries(parsed.q)) {
      if (/^[A-Za-z0-9_-]{1,191}$/.test(questionId) && typeof note === "string" && Buffer.byteLength(note, "utf8") <= TRAINING_NOTE_MAX_RAW_QUESTION_BYTES) {
        q[questionId] = note;
      }
    }
    return { v: 1, q };
  } catch {
    return emptyDocument();
  }
}

function encodeDocument(document: ScratchDocument) {
  const raw = Buffer.from(JSON.stringify(document), "utf8");
  return deflateRawSync(raw, { level: 9 }).toString("base64");
}

const SAVE_SCRIPT = `
local dataKey = KEYS[1]
local sizesKey = KEYS[2]
local expiriesKey = KEYS[3]
local totalKey = KEYS[4]
local testId = ARGV[1]
local payload = ARGV[2]
local ttl = tonumber(ARGV[3])
local expiresAt = tonumber(ARGV[4])
local nowMs = tonumber(ARGV[5])
local budget = tonumber(ARGV[6])
local cleanupBatch = tonumber(ARGV[7])
local prefix = ARGV[8]

local expired = redis.call('ZRANGEBYSCORE', expiriesKey, '-inf', nowMs, 'LIMIT', 0, cleanupBatch)
for _, expiredId in ipairs(expired) do
  local oldSize = tonumber(redis.call('HGET', sizesKey, expiredId) or '0')
  if oldSize > 0 then
    redis.call('DECRBY', totalKey, oldSize)
  end
  redis.call('HDEL', sizesKey, expiredId)
  redis.call('ZREM', expiriesKey, expiredId)
  redis.call('DEL', prefix .. expiredId)
end

local oldSize = tonumber(redis.call('HGET', sizesKey, testId) or '0')
local newSize = string.len(payload)
local total = tonumber(redis.call('GET', totalKey) or '0')
if total < 0 then total = 0 end
local projected = total - oldSize + newSize
if projected > budget then
  return {0, newSize, projected}
end

redis.call('SET', dataKey, payload, 'EX', ttl)
redis.call('HSET', sizesKey, testId, newSize)
redis.call('ZADD', expiriesKey, expiresAt, testId)
redis.call('SET', totalKey, projected)
return {1, newSize, projected}
`;

const DELETE_SCRIPT = `
local dataKey = KEYS[1]
local sizesKey = KEYS[2]
local expiriesKey = KEYS[3]
local totalKey = KEYS[4]
local testId = ARGV[1]
local oldSize = tonumber(redis.call('HGET', sizesKey, testId) or '0')
redis.call('DEL', dataKey)
redis.call('HDEL', sizesKey, testId)
redis.call('ZREM', expiriesKey, testId)
if oldSize > 0 then
  local total = tonumber(redis.call('GET', totalKey) or '0') - oldSize
  if total < 0 then total = 0 end
  redis.call('SET', totalKey, total)
end
return oldSize
`;

const TOUCH_SCRIPT = `
local dataKey = KEYS[1]
if redis.call('EXISTS', dataKey) == 0 then return 0 end
redis.call('EXPIRE', dataKey, tonumber(ARGV[2]))
redis.call('ZADD', KEYS[2], tonumber(ARGV[3]), ARGV[1])
return 1
`;

async function loadDocument(testId: string) {
  await ensureRedisReady();
  return decodeDocument(await redisClient.get(dataKey(testId)));
}

export async function getTrainingQuestionScratch(testId: string, questionId: string) {
  const document = await loadDocument(testId);
  await touchTrainingTestScratch(testId);
  return document.q[questionId] ?? "";
}

export async function saveTrainingQuestionScratch(testId: string, questionId: string, note: string) {
  if (Buffer.byteLength(note, "utf8") > TRAINING_NOTE_MAX_RAW_QUESTION_BYTES) {
    throw new TrainingNoteStorageLimitError();
  }

  const document = await loadDocument(testId);
  if (note.trim()) document.q[questionId] = note;
  else delete document.q[questionId];

  if (!Object.keys(document.q).length) {
    await deleteTrainingTestScratch(testId);
    return { bytes: 0 };
  }

  const encoded = encodeDocument(document);
  const encodedBytes = Buffer.byteLength(encoded, "utf8");
  if (encodedBytes > TRAINING_NOTE_MAX_COMPRESSED_TEST_BYTES) {
    throw new TrainingNoteStorageLimitError();
  }

  await ensureRedisReady();
  const now = Date.now();
  const result = await redisClient.eval(
    SAVE_SCRIPT,
    4,
    dataKey(testId),
    SIZE_HASH_KEY,
    EXPIRY_ZSET_KEY,
    TOTAL_BYTES_KEY,
    testId,
    encoded,
    TRAINING_NOTE_TTL_SECONDS,
    now + (TRAINING_NOTE_TTL_SECONDS * 1000),
    now,
    TRAINING_NOTE_GLOBAL_PAYLOAD_BUDGET_BYTES,
    CLEANUP_BATCH,
    SCRATCH_PREFIX,
  ) as [number, number, number];

  if (Number(result?.[0]) !== 1) throw new TrainingNoteStorageLimitError("TRAINING_NOTE_GLOBAL_STORAGE_LIMIT");
  return { bytes: Number(result?.[1] ?? encodedBytes) };
}

export async function touchTrainingTestScratch(testId: string) {
  try {
    await ensureRedisReady();
    const now = Date.now();
    await redisClient.eval(
      TOUCH_SCRIPT,
      2,
      dataKey(testId),
      EXPIRY_ZSET_KEY,
      testId,
      TRAINING_NOTE_TTL_SECONDS,
      now + (TRAINING_NOTE_TTL_SECONDS * 1000),
    );
    return true;
  } catch {
    return false;
  }
}

export async function deleteTrainingTestScratch(testId: string) {
  try {
    await ensureRedisReady();
    await redisClient.eval(
      DELETE_SCRIPT,
      4,
      dataKey(testId),
      SIZE_HASH_KEY,
      EXPIRY_ZSET_KEY,
      TOTAL_BYTES_KEY,
      testId,
    );
    return true;
  } catch {
    return false;
  }
}
