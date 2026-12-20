import * as Sentry from "@sentry/node";

const dsn = (process.env.SENTRY_DSN ?? "").trim();

export const serverSentryEnabled = dsn.length > 0;

let started = false;

/** Server-side error tracking. Inert unless the deployment sets SENTRY_DSN. */
export function initServerObservability() {
  if (!serverSentryEnabled || started) return;
  started = true;
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV,
    release: process.env.SENTRY_RELEASE,
    tracesSampleRate: 0.1,
  });
}

export type SentryContext = { route: string; integration?: string; userId?: string };

/** Expected refusals are part of normal traffic, not incidents. */
const expected = new Set(["UnauthorizedError", "ForbiddenError"]);

export async function withSentry<T>(context: SentryContext, run: () => Promise<T>): Promise<T> {
  initServerObservability();
  try {
    return await run();
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (serverSentryEnabled && !expected.has(name)) {
      Sentry.withScope((scope) => {
        scope.setTag("route", context.route);
        if (context.integration) scope.setTag("integration", context.integration);
        if (context.userId) scope.setUser({ id: context.userId });
        Sentry.captureException(error);
      });
    }
    throw error;
  }
}
