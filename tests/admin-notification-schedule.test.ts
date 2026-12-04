import assert from "node:assert/strict";
import test from "node:test";

import { parseRiyadhSchedule } from "../features/notifications/model/riyadh-schedule.ts";
import { deliverBrowserPush } from "../features/notifications/model/browser-push-delivery.ts";

test("blank notification schedule queues an immediate send", () => {
  const now = new Date("2026-12-05T12:00:00.000Z");
  assert.deepEqual(parseRiyadhSchedule("", "", "", now), { ok: true, mode: "immediate", scheduledAt: now });
});

test("future Gregorian Riyadh time is saved as the correct UTC instant", () => {
  const result = parseRiyadhSchedule("2026-12-06", "00", "15", new Date("2026-12-05T12:00:00.000Z"));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.mode, "scheduled");
    assert.equal(result.scheduledAt.toISOString(), "2026-12-05T21:15:00.000Z");
  }
});

test("invalid, partial, past and impossible dates are rejected without rollover", () => {
  const now = new Date("2026-12-05T12:00:00.000Z");
  for (const [date, hour, minute] of [
    ["2026-02-30", "10", "00"], ["2026-12-06", "24", "00"],
    ["2026-12-06", "10", "60"], ["2026-12-06", "", "00"],
    ["", "10", "00"], ["2026-13-01", "10", "00"],
  ]) assert.deepEqual(parseRiyadhSchedule(date, hour, minute, now), { ok: false, error: "INVALID_SCHEDULE" });
  assert.deepEqual(parseRiyadhSchedule("2026-12-05", "15", "00", now), { ok: false, error: "PAST_SCHEDULE" });
  assert.deepEqual(parseRiyadhSchedule("2026-12-05", "14", "59", now), { ok: false, error: "PAST_SCHEDULE" });
});

test("browser push failure never counts as delivered and expired subscriptions are removed", async () => {
  const subscriptions = [
    { id: "one", endpoint: "https://push.example/one", p256dh: "key", auth: "auth" },
    { id: "two", endpoint: "https://push.example/two", p256dh: "key", auth: "auth" },
  ];
  const removed: string[] = [];
  const payload = { title: "Test", body: "Test", url: "/notifications" };
  const failed = await deliverBrowserPush(subscriptions, payload, async (subscription) => {
    throw Object.assign(new Error("push failed"), { statusCode: subscription.id === "one" ? 410 : 503 });
  }, async (id) => { removed.push(id); });
  assert.deepEqual(failed, { delivered: false, sent: 0, attempted: 2 });
  assert.deepEqual(removed, ["one"]);
  const noSubscription = await deliverBrowserPush([], payload, async () => undefined, async () => undefined);
  assert.deepEqual(noSubscription, { delivered: false, sent: 0, attempted: 0 });
  const succeeded = await deliverBrowserPush(subscriptions, payload, async (subscription) => {
    if (subscription.id === "two") throw new Error("push failed");
  }, async () => undefined);
  assert.deepEqual(succeeded, { delivered: true, sent: 1, attempted: 2 });
});
