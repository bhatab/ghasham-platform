type SentryEventShape = {
  message?: string;
  logentry?: unknown;
  request?: unknown;
  user?: unknown;
  extra?: unknown;
  breadcrumbs?: unknown;
  contexts?: unknown;
  transaction?: unknown;
  threads?: unknown;
  tags?: Record<string, unknown>;
  exception?: {
    values?: Array<{
      type?: string;
      value?: string;
      thread_id?: string | number;
      stacktrace?: { frames?: Array<Record<string, unknown>> };
    }>;
  };
};

/** Keep stack locations and error classes while dropping request/student data. */
export function scrubSentryEvent<T>(input: T): T {
  const event = input as unknown as SentryEventShape;

  delete event.request;
  delete event.user;
  delete event.extra;
  delete event.breadcrumbs;
  delete event.contexts;
  delete event.transaction;
  delete event.threads;
  delete event.logentry;

  if (event.exception?.values) {
    for (const exception of event.exception.values) {
      exception.value = exception.type || "Error";
      delete exception.thread_id;
      for (const frame of exception.stacktrace?.frames ?? []) {
        delete frame.abs_path;
        delete frame.context_line;
        delete frame.pre_context;
        delete frame.post_context;
        delete frame.vars;
        delete frame.module_metadata;
      }
    }
    delete event.message;
  } else if (event.message !== "API server error") {
    delete event.message;
  }

  const tags: Record<string, unknown> = {};
  for (const key of ["http.status_code", "api.error_code"]) {
    const value = event.tags?.[key];
    if (typeof value === "string" || typeof value === "number") tags[key] = value;
  }
  event.tags = tags;
  return input;
}
