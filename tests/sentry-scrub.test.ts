import test from "node:test";
import assert from "node:assert/strict";

import { scrubSentryEvent } from "../lib/observability/sentry-scrub.ts";

test("Sentry events discard request, identity, content, and free-form metadata", () => {
  const event = {
    message: "phone 966500000000 and answer: secret",
    request: { url: "/exam?answer=secret", headers: { cookie: "session" }, data: { answer: "secret" } },
    user: { id: "student-123", email: "student@example.test" },
    extra: { answer: "secret" },
    breadcrumbs: [{ message: "typed answer" }],
    contexts: { browser: { name: "private" } },
    tags: { "http.status_code": 500, "api.error_code": "INTERNAL_ERROR", student: "student-123" },
    exception: { values: [{ type: "TypeError", value: "answer secret", stacktrace: { frames: [
      { filename: "app/route.ts", function: "GET", lineno: 42, abs_path: "/private/student", context_line: "answer", vars: { answer: "secret" } },
    ] } }] },
  };

  assert.equal(scrubSentryEvent(event), event);
  assert.equal(event.message, undefined);
  assert.equal(event.request, undefined);
  assert.equal(event.user, undefined);
  assert.equal(event.extra, undefined);
  assert.equal(event.breadcrumbs, undefined);
  assert.equal(event.contexts, undefined);
  assert.deepEqual(event.tags, { "http.status_code": 500, "api.error_code": "INTERNAL_ERROR" });
  assert.equal(event.exception.values[0].value, "TypeError");
  assert.equal(event.exception.values[0].stacktrace.frames[0].filename, "app/route.ts");
  assert.equal(event.exception.values[0].stacktrace.frames[0].abs_path, undefined);
  assert.equal(event.exception.values[0].stacktrace.frames[0].context_line, undefined);
  assert.equal(event.exception.values[0].stacktrace.frames[0].vars, undefined);
});

test("only the fixed API error label may remain as a message", () => {
  assert.equal(scrubSentryEvent({ message: "API server error", tags: { "http.status_code": "502" } }).message, "API server error");
  assert.equal(scrubSentryEvent({ message: "GET /students/123 failed" }).message, undefined);
});
