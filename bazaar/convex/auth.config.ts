/**
 * Convex verifies every caller's JWT against this config.
 *
 * Better Auth signs the tokens (see `AUTH_JWT_ISSUER` in `src/lib/auth/server.ts`)
 * with RS256 and `aud: "convex"`. `AUTH_JWKS_URL` must be the public origin's
 * `/convex-jwks` route, because Convex fetches it from its own network.
 */
const issuer = process.env.AUTH_JWT_ISSUER ?? "https://bazaar.app/api/auth";
const jwks = process.env.AUTH_JWKS_URL;

if (!jwks) {
  throw new Error(
    "AUTH_JWKS_URL is required to deploy: set it to <public origin>/convex-jwks",
  );
}

export default {
  providers: [
    {
      type: "customJwt" as const,
      issuer,
      jwks,
      algorithm: "RS256" as const,
      applicationID: "convex",
    },
  ],
};
