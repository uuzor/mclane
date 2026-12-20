import * as Sentry from "@sentry/react";

const dsn = String(
  (import.meta.env as Record<string, string | undefined>).VITE_SENTRY_DSN ?? "",
).trim();

export const sentryEnabled = dsn.length > 0;

/** Client error tracking, active only when VITE_SENTRY_DSN is configured. */
export function initObservability() {
  if (!sentryEnabled || typeof window === "undefined") return;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0.1,
  });
}

/** Report a handled failure that would otherwise disappear into a fallback path. */
export function reportError(error: unknown, context: Record<string, string> = {}) {
  if (!sentryEnabled || typeof window === "undefined") return;
  Sentry.withScope((scope) => {
    for (const [key, value] of Object.entries(context)) scope.setTag(key, value);
    Sentry.captureException(error);
  });
}

/** Attach the signed-in user to client events, or clear it on sign-out. */
export function setObservabilityUser(id: string | undefined) {
  if (!sentryEnabled || typeof window === "undefined") return;
  Sentry.setUser(id ? { id } : null);
}
