#!/usr/bin/env node
/** Run outside the application container so a stopped container is detectable. */
const endpoint = process.env.GHASHAM_MONITOR_URL;
const webhook = process.env.GHASHAM_ALERT_WEBHOOK_URL;
const token = process.env.GHASHAM_MONITOR_TOKEN;
const intervalMs = Math.max(15_000, Number(process.env.GHASHAM_MONITOR_INTERVAL_MS) || 30_000);
const minFreeBytes = Math.max(0, Number(process.env.GHASHAM_MIN_FREE_MB) || 512) * 1024 * 1024;
if (!endpoint) throw new Error("GHASHAM_MONITOR_URL is required");
const target = new URL(endpoint);
if (!['http:', 'https:'].includes(target.protocol)) throw new Error("Invalid health URL");

let previous = null;
async function check() {
  let state = 'healthy';
  let details = {};
  try {
    const response = await fetch(target, {
      signal: AbortSignal.timeout(8_000),
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: 'no-store',
    });
    const body = await response.json();
    if (!response.ok || !body.ok) state = 'unhealthy';
    else if (body.database === false || body.redis === false) state = 'unhealthy';
    else if (body.disk && body.disk.freeBytes < minFreeBytes) state = 'low_disk';
    details = { database: body.database, redis: body.redis, freeBytes: body.disk?.freeBytes };
  } catch { state = 'unreachable'; }
  if (state === previous) return;
  previous = state;
  const event = { service: 'ghasham', state, at: new Date().toISOString(), ...details };
  process.stdout.write(`${JSON.stringify(event)}\n`);
  if (!webhook) return;
  try {
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`Alert endpoint returned ${response.status}`);
  } catch (error) { console.error('Alert delivery failed:', error instanceof Error ? error.message : error); }
}

await check();
setInterval(() => { void check(); }, intervalMs);
