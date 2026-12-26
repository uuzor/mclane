import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { DAY_MS } from "./lib/offers";
import { viewerId } from "./lib/moderation";

/** One view per device per offer per half hour; a chat is always counted. */
const VIEW_DEDUPE_MS = 30 * 60 * 1000;

/**
 * What buyers do with an offer, recorded so the seller can be shown a number.
 * Anonymous by design: a device id, never a name or a phone number.
 */
export const track = mutation({
  args: {
    kind: v.union(v.literal("view"), v.literal("chat")),
    shopSlug: v.string(),
    dealId: v.optional(v.string()),
    /** Where the buyer was: `feed`, `deal`, `shop`, `map`. */
    source: v.optional(v.string()),
    deviceId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", args.shopSlug))
      .unique();
    if (!shop) return null;

    const dealId = args.dealId ? ctx.db.normalizeId("deals", args.dealId) : null;
    const now = Date.now();

    if (args.kind === "view" && args.deviceId) {
      const recent = await ctx.db
        .query("offerEvents")
        .withIndex("by_shop_at", (q) => q.eq("shopId", shop._id).gte("at", now - VIEW_DEDUPE_MS))
        .collect();
      const seen = recent.some(
        (event) =>
          event.kind === "view" &&
          event.deviceId === args.deviceId &&
          (event.dealId ?? null) === dealId,
      );
      if (seen) return null;
    }

    await ctx.db.insert("offerEvents", {
      kind: args.kind,
      shopId: shop._id,
      ...(dealId ? { dealId } : {}),
      source: args.source?.slice(0, 16),
      deviceId: args.deviceId?.slice(0, 64),
      at: now,
    });
    return null;
  },
});

/**
 * The sentence a seller is sold on: "47 views, 9 WhatsApp chats this week".
 * Scoped to the signed-in seller's own shops.
 */
export const forSeller = query({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, { days }) => {
    const ownerId = await viewerId(ctx);
    if (!ownerId) return { views: 0, chats: 0, deals: [] as { dealId: string; views: number; chats: number }[] };

    const shops = await ctx.db
      .query("shops")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", ownerId))
      .collect();
    const since = Date.now() - (days ?? 7) * DAY_MS;

    const events = (
      await Promise.all(
        shops.map((shop) =>
          ctx.db
            .query("offerEvents")
            .withIndex("by_shop_at", (q) => q.eq("shopId", shop._id).gte("at", since))
            .collect(),
        ),
      )
    ).flat();

    const totals = new Map<string, { views: number; chats: number }>();
    let views = 0;
    let chats = 0;
    for (const event of events) {
      const isView = event.kind === "view";
      if (isView) views += 1;
      else chats += 1;
      if (!event.dealId) continue;
      const entry = totals.get(event.dealId) ?? { views: 0, chats: 0 };
      if (isView) entry.views += 1;
      else entry.chats += 1;
      totals.set(event.dealId, entry);
    }

    return {
      views,
      chats,
      deals: [...totals.entries()].map(([dealId, counts]) => ({ dealId, ...counts })),
    };
  },
});
