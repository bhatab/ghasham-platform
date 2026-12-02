import type { Instrumentation } from "next";

// Next captures uncaught server errors here. Route templates and error digests
// are useful for alert correlation without logging student answers, URLs,
// cookies, request bodies or third-party prompt contents.
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.SENTRY_DSN) {
    try {
      const { captureRequestError } = await import("@sentry/nextjs");
      captureRequestError(error, {
        method: request.method,
        path: context.routePath,
        headers: {},
      }, context);
    } catch {
      // Error reporting must never prevent the application from handling the request.
    }
  }

  const digest = error && typeof error === "object" && "digest" in error && typeof error.digest === "string"
    ? error.digest.slice(0, 80)
    : undefined;
  console.error(JSON.stringify({
    event: "server_request_error",
    at: new Date().toISOString(),
    method: request.method,
    route: context.routePath,
    type: context.routeType,
    errorType: error instanceof Error ? error.name : "UnknownError",
    digest,
  }));
};

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { dispatchDueNotifications } = await import("@/lib/notification-dispatch");
  const run = () => void dispatchDueNotifications().catch((error) => console.error("Notification dispatch failed", error));
  run();
  setInterval(run, 30_000).unref();
}
