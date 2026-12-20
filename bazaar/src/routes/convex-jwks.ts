import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth/server";

/**
 * Public JWKS for the Convex deployment.
 *
 * Better Auth serves the keys under its own base path (`/api/auth/jwks`); Convex
 * is configured with this stable root path in `convex/auth.config.ts`, so moving
 * the auth base path does not silently break token verification.
 */
export const Route = createFileRoute("/convex-jwks")({
  server: {
    handlers: {
      GET: async () => {
        const jwks = await auth.api.getJwks();
        return Response.json(jwks, {
          headers: { "cache-control": "public, max-age=300" },
        });
      },
    },
  },
});
