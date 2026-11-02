import { readFileSync } from "node:fs";
import { availableParallelism, totalmem } from "node:os";

const MiB = 1024 * 1024;

function readOptional(path) {
  try { return readFileSync(path, "utf8").trim(); } catch { return null; }
}

export function cgroupMemoryBytes(v2, v1) {
  for (const raw of [v2, v1]) {
    if (!raw || raw === "max") continue;
    const bytes = Number(raw);
    // v1 often returns an impossibly large sentinel for unlimited memory.
    if (Number.isSafeInteger(bytes) && bytes > 0 && bytes < 1024 ** 5) return bytes;
  }
  return null;
}

export function cgroupQuotaCpus(v2, v1Quota, v1Period) {
  if (v2) {
    const [quota, period] = v2.split(/\s+/);
    if (quota !== "max" && Number(quota) > 0 && Number(period) > 0) {
      return Math.max(1, Math.ceil(Number(quota) / Number(period)));
    }
  }
  if (Number(v1Quota) > 0 && Number(v1Period) > 0) {
    return Math.max(1, Math.ceil(Number(v1Quota) / Number(v1Period)));
  }
  return null;
}

function bounded(n, min, max) { return Math.min(max, Math.max(min, Math.floor(n))); }

/** Conservative startup budget; leave room for Chromium, native allocations and the OS. */
export function calculateBudget(memoryMiB, cpuCount) {
  if (!Number.isFinite(memoryMiB) || memoryMiB < 1024) {
    throw new Error("At least 1024 MiB of memory is required (2048 MiB recommended for PDFs).");
  }
  const memory = Math.floor(memoryMiB);
  const cpus = bounded(cpuCount, 1, 8);
  return {
    memoryBudgetMiB: memory,
    cpus,
    nodeHeapMiB: bounded(memory * 0.35, 256, 2048),
    mariaBufferMiB: bounded(memory * 0.20, 128, 1024),
    redisMaxMiB: bounded(memory * 0.10, 64, 512),
    dbPoolSize: bounded(cpus * 3, 3, 24),
    mariaConnections: bounded(cpus * 12, 24, 100),
    uvThreadpoolSize: bounded(cpus * 2, 4, 16),
  };
}

export function detectBudget() {
  const cgroupBytes = cgroupMemoryBytes(
    readOptional("/sys/fs/cgroup/memory.max"),
    readOptional("/sys/fs/cgroup/memory/memory.limit_in_bytes"),
  );
  const hostMemory = Math.floor(totalmem() / MiB);
  const detectedMemory = Math.floor(Math.min(cgroupBytes ?? Infinity, totalmem()) / MiB);
  const override = process.env.GHASHAM_MEMORY_BUDGET_MB;
  const requested = override ? Number(override) : Math.min(detectedMemory, 4096);
  if (!Number.isFinite(requested) || requested > detectedMemory || requested < 1024) {
    throw new Error(`GHASHAM_MEMORY_BUDGET_MB must be between 1024 and ${detectedMemory} MiB`);
  }
  const quota = cgroupQuotaCpus(
    readOptional("/sys/fs/cgroup/cpu.max"),
    readOptional("/sys/fs/cgroup/cpu/cpu.cfs_quota_us"),
    readOptional("/sys/fs/cgroup/cpu/cpu.cfs_period_us"),
  );
  const cpus = Math.min(quota ?? Infinity, availableParallelism());
  return { ...calculateBudget(requested, cpus), detectedMemoryMiB: detectedMemory, hostMemoryMiB: hostMemory };
}

if (process.argv[1]?.endsWith("resources.mjs")) {
  try {
    const budget = detectBudget();
    const mapping = {
      GHASHAM_MEMORY_MB: budget.memoryBudgetMiB,
      GHASHAM_CPUS: budget.cpus,
      GHASHAM_NODE_HEAP_MB: budget.nodeHeapMiB,
      GHASHAM_MARIA_BUFFER_MB: budget.mariaBufferMiB,
      GHASHAM_REDIS_MAX_MB: budget.redisMaxMiB,
      GHASHAM_MARIA_CONNECTIONS: budget.mariaConnections,
      DB_POOL_SIZE: budget.dbPoolSize,
      UV_THREADPOOL_SIZE: budget.uvThreadpoolSize,
    };
    for (const [key, value] of Object.entries(mapping)) {
      process.stdout.write(`${key}=${value}\n`);
    }
  } catch (error) {
    console.error(`[resources] ${error.message}`);
    process.exitCode = 1;
  }
}
