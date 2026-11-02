import test from "node:test";
import assert from "node:assert/strict";
import { cgroupMemoryBytes, cgroupQuotaCpus, calculateBudget } from "../scripts/docker/resources.mjs";

test("cgroup memory accepts v2, falls back to v1 and ignores unlimited sentinels", () => {
  assert.equal(cgroupMemoryBytes("2147483648", null), 2147483648);
  assert.equal(cgroupMemoryBytes("max", "1073741824"), 1073741824);
  assert.equal(cgroupMemoryBytes("max", "9223372036854771712"), null);
});

test("CPU quotas scale allocations without exceeding safe caps", () => {
  assert.equal(cgroupQuotaCpus("150000 100000", null, null), 2);
  assert.equal(cgroupQuotaCpus("max 100000", "200000", "100000"), 2);
  assert.equal(cgroupQuotaCpus("max 100000", null, null), null);
  assert.deepEqual(calculateBudget(2048, 2), {
    memoryBudgetMiB: 2048, cpus: 2, nodeHeapMiB: 716, mariaBufferMiB: 409,
    redisMaxMiB: 204, dbPoolSize: 6, mariaConnections: 24, uvThreadpoolSize: 4,
  });
});

test("too-small memory limits fail instead of causing a crash loop", () => {
  assert.throws(() => calculateBudget(512, 1), /At least 1024/);
});
