import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { logModeration, requireAdmin, shopStatus } from "./lib/moderation";

/**
 * Admin review of new shops. Everything here is gated on `ADMIN_EMAILS`, matched
 * against the email in the caller's Better Auth JWT. Approving is the only way a
 * shop becomes visible publicly.
 */

const decision = v.union(v.literal("approve"), v.literal("reject"), v.literal("suspend"));

function summary(shop: Doc<"shops">, photoUrl: string | null) {
  return {
    id: shop._id,
    slug: shop.slug,
    name: shop.name,
    kind: shop.kind,
    category: shop.category,
    city: shop.city,
    neighborhood: shop.neighborhood,
    address: shop.address,
    blurb: shop.blurb,
    phone: shop.phone ?? "",
    hours: shop.hours ?? "",
    open: shop.open,
    close: shop.close,
    source: shop.source ?? "web",
    status: shopStatus(shop),
    rejectionReason: shop.rejectionReason ?? "",
    submittedAt: shop.submittedAt ?? shop._creationTime,
    createdAt: shop._creationTime,
    photoUrl,
  };
}

/** Every shop that is not approved, oldest submission first, plus recent decisions. */
export const queue = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const shops = await ctx.db.query("shops").collect();
    const waiting = shops
      .filter((shop) => shopStatus(shop) !== "approved")
      .sort((a, b) => (a.submittedAt ?? a._creationTime) - (b.submittedAt ?? b._creationTime));

    const events = await ctx.db.query("moderationEvents").withIndex("by_at").order("desc").take(20);

    return {
      waiting: await Promise.all(
        waiting.map(async (shop) => ({
          ...summary(shop, shop.photoId ? await ctx.storage.getUrl(shop.photoId) : null),
          itemCount: (
            await ctx.db
              .query("catalogItems")
              .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
              .collect()
          ).length,
        })),
      ),
      recent: await Promise.all(
        events.map(async (event) => {
          const shop = await ctx.db.get(event.shopId);
          return {
            id: event._id,
            shopId: event.shopId,
            shopName: shop?.name ?? "Deleted shop",
            action: event.action,
            byEmail: event.byEmail,
            reason: event.reason ?? "",
            at: event.at,
          };
        }),
      ),
    };
  },
});

/** Everything a reviewer needs to decide: the shop, its catalog, photos and messages. */
export const detail = query({
  args: { shopId: v.id("shops") },
  handler: async (ctx, { shopId }) => {
    await requireAdmin(ctx);
    const shop = await ctx.db.get(shopId);
    if (!shop) return null;

    const [items, media, channel, events] = await Promise.all([
      ctx.db
        .query("catalogItems")
        .withIndex("by_shop", (q) => q.eq("shopId", shopId))
        .collect(),
      ctx.db
        .query("mediaAssets")
        .withIndex("by_shop", (q) => q.eq("shopId", shopId))
        .collect(),
      ctx.db
        .query("sellerChannels")
        .withIndex("by_shop", (q) => q.eq("shopId", shopId))
        .first(),
      ctx.db.query("moderationEvents").withIndex("by_shop", (q) => q.eq("shopId", shopId)).collect(),
    ]);

    const messages = channel
      ? await ctx.db
          .query("waMessages")
          .withIndex("by_waId", (q) => q.eq("waId", channel.waId))
          .order("desc")
          .take(20)
      : [];

    return {
      ...summary(shop, shop.photoId ? await ctx.storage.getUrl(shop.photoId) : null),
      items: await Promise.all(
        items.map(async (item) => ({
          id: item._id,
          name: item.name,
          price: item.price,
          currency: item.currency,
          unit: item.unit ?? null,
          available: item.available,
          imageUrl: item.imageId ? await ctx.storage.getUrl(item.imageId) : null,
        })),
      ),
      media: await Promise.all(
        media.map(async (asset) => ({
          id: asset._id,
          kind: asset.kind,
          mime: asset.mime ?? "",
          url: asset.storageId ? await ctx.storage.getUrl(asset.storageId) : null,
          createdAt: asset.createdAt,
        })),
      ),
      channel: channel ? { waId: channel.waId, displayName: channel.displayName ?? "" } : null,
      transcript: messages
        .reverse()
        .map((message) => ({
          id: message._id,
          direction: message.direction,
          type: message.type,
          body: message.body ?? "",
          at: message.createdAt,
        })),
      events: events
        .sort((a, b) => b.at - a.at)
        .map((event) => ({
          id: event._id,
          action: event.action,
          byEmail: event.byEmail,
          reason: event.reason ?? "",
          at: event.at,
        })),
    };
  },
});

/** Approve, reject or suspend a shop. Every decision writes an audit row. */
export const decide = mutation({
  args: {
    shopId: v.id("shops"),
    action: decision,
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { shopId, action, reason }) => {
    const { email } = await requireAdmin(ctx);
    const shop = await ctx.db.get(shopId);
    if (!shop) throw new Error("Shop not found");
    if (action === "reject" && !reason?.trim()) throw new Error("Say why the shop was rejected");

    const at = Date.now();
    await ctx.db.patch(shopId, {
      status: action === "approve" ? "approved" : action === "reject" ? "rejected" : "suspended",
      reviewedAt: at,
      reviewedBy: email,
      ...(action === "approve"
        ? { rejectionReason: undefined }
        : { rejectionReason: reason?.trim() || undefined }),
    });
    await logModeration(ctx, { shopId, action, byEmail: email, reason: reason?.trim() });

    return { status: action === "approve" ? "approved" : action === "reject" ? "rejected" : "suspended" };
  },
});

/** Badge count for the admin nav. Non-admins get 0 instead of a throw. */
export const pendingCount = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    const email = identity?.email?.toLowerCase();
    const admins = (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean);
    if (!email || !admins.includes(email)) return 0;
    const shops = await ctx.db.query("shops").collect();
    return shops.filter((shop) => shopStatus(shop) !== "approved").length;
  },
});

/** Whether the signed-in account can review shops, for hiding the nav entry. */
export const isAdmin = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    const email = identity?.email?.toLowerCase();
    if (!email) return false;
    return (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean)
      .includes(email);
  },
});

/**
 * One-off: shops written before moderation existed have no `status` and would stay
 * invisible. Run once after deploying this phase with
 * `npx convex run moderation:backfillApproved`.
 */
export const backfillApproved = internalMutation({
  args: {},
  handler: async (ctx) => {
    const shops = await ctx.db.query("shops").collect();
    let updated = 0;
    for (const shop of shops) {
      if (shop.status !== undefined) continue;
      await ctx.db.patch(shop._id, {
        status: "approved",
        submittedAt: shop._creationTime,
        reviewedAt: Date.now(),
        reviewedBy: "backfill",
      });
      updated += 1;
    }
    return updated;
  },
});
