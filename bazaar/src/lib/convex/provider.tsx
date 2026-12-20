import { useCallback, useMemo, useState, type ReactNode } from "react";
import { ConvexProviderWithAuth, ConvexReactClient } from "convex/react";
import { authClient, authEnabled } from "@/lib/auth/client";

const url = String(
  (import.meta.env as Record<string, string | undefined>).VITE_CONVEX_URL ?? "",
).trim();

/**
 * Convex connection for the whole app.
 *
 * Every call — query, mutation, subscription — carries the signed-in user's
 * Better Auth JWT, so Convex resolves the caller itself. Without this the
 * deployment had no way to tell a seller from a stranger: `seller.mine` took an
 * `ownerId` argument and `bookings.list` was readable by anyone.
 */
function useAuthForConvex() {
  const { data, isPending } = authClient.useSession();

  const fetchAccessToken = useCallback(async () => {
    if (!authEnabled) return null;
    try {
      const result = await authClient.token();
      return result.data?.token ?? null;
    } catch {
      // Signed out, or the session expired between render and fetch. Convex
      // treats a null token as unauthenticated; the UI shows the sign-in gate.
      return null;
    }
  }, []);

  const isAuthenticated = Boolean(data?.user);
  return useMemo(
    () => ({ isLoading: isPending, isAuthenticated, fetchAccessToken }),
    [isPending, isAuthenticated, fetchAccessToken],
  );
}

export function ConvexAppProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => (url ? new ConvexReactClient(url) : null));
  if (!client) return <>{children}</>;
  return (
    <ConvexProviderWithAuth client={client} useAuth={useAuthForConvex}>
      {children}
    </ConvexProviderWithAuth>
  );
}
