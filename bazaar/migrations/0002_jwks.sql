-- Signing keys for the Better Auth JWT plugin (`jwt()`), used by Convex to verify
-- every caller. Keys are encrypted with the auth secret; rotation is optional.
create table if not exists "jwks" (
  "id" text not null primary key,
  "publicKey" text not null,
  "privateKey" text not null,
  "createdAt" timestamptz default CURRENT_TIMESTAMP not null,
  "expiresAt" timestamptz
);
