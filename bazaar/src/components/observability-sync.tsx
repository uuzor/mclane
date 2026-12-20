import { useEffect } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { setObservabilityUser } from "@/lib/observability";

/** Keeps Sentry's user context in step with the session (client only). */
export function ObservabilitySync() {
  const { user } = useCurrentUserState();
  const id = user?.id;

  useEffect(() => {
    setObservabilityUser(id);
  }, [id]);

  return null;
}
