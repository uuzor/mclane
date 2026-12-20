import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

/**
 * Shop moderation. A shop is public only when `status` is `approved`; anything
 * else (including rows written before moderation existed, which have no status)
 * stays out of every public read.
 */

export type ShopStatus = NonNullable<Doc<"shops">["status"]>;

export function shopStatus(shop: Doc<"shops">): ShopStatus {
  return shop.status ?? "pending";
}

export function isApproved(shop: Doc<"shops">): boolean {
  return shopStatus(shop) === "approved";
}

function adminEmails() {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

/** Admins are listed in `ADMIN_EMAILS`; the identity comes from the Better Auth JWT. */
export async function requireAdmin(ctx: MutationCtx | QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Sign in to review shops");
  const email = identity.email?.toLowerCase();
  const admins = adminEmails();
  if (!email || !admins.includes(email)) throw new Error("That account cannot review shops");
  return { email, subject: identity.subject };
}

/** The signed-in seller's id, or null when the session has not resolved yet. */
export async function viewerId(ctx: MutationCtx | QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  return identity?.subject ?? null;
}

/** Public reads keep only approved shops; owners keep seeing their own. */
export function visibleTo(shop: Doc<"shops">, viewer: string | null): boolean {
  if (isApproved(shop)) return true;
  return Boolean(viewer && shop.ownerId && shop.ownerId === viewer);
}

export async function logModeration(
  ctx: MutationCtx,
  args: {
    shopId: Id<"shops">;
    action: Doc<"moderationEvents">["action"];
    byEmail: string;
    reason?: string;
  },
) {
  await ctx.db.insert("moderationEvents", {
    shopId: args.shopId,
    action: args.action,
    byEmail: args.byEmail,
    at: Date.now(),
    ...(args.reason ? { reason: args.reason } : {}),
  });
}
