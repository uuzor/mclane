import { internalMutation, query } from "./_generated/server";
import { v } from "convex/values";
import { dealSource } from "./schema";
import { viewerId, visibleTo } from "./lib/moderation";
import { dealLive, redemptionsLeft } from "./lib/pricing";
import type { Doc } from "./_generated/dataModel";

/** The shape the shop page and the seller dashboard read. */
export function publicDeal(deal: Doc<"deals">, now: number) {
  return {
    id: deal._id,
    title: deal.title,
    detail: deal.detail,
    pct: deal.pct,
    startsAt: deal.startsAt,
    endsAt: deal.endsAt,
    scope: deal.scope ?? ("shop" as const),
    itemIds: deal.itemIds ?? [],
    minQty: deal.minQty ?? 1,
    redemptionLimit: deal.redemptionLimit ?? null,
    redeemed: deal.redeemed ?? 0,
    remaining: redemptionsLeft(deal),
    active: deal.active,
    live: dealLive(deal, now),
    source: deal.source,
  };
}

/**
 * Every deal a buyer can act on, with its item scope and caps, so the price shown
 * on an item tile is the price the server records on the request.
 */
export const live = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!shop || !visibleTo(shop, await viewerId(ctx))) return [];

    const now = Date.now();
    const deals = await ctx.db
      .query("deals")
      .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
      .collect();
    return deals
      .filter((deal) => deal.active && deal.endsAt > now)
      .map((deal) => publicDeal(deal, now))
      .sort((a, b) => b.pct - a.pct);
  },
});

/** Webhook path: an external system (sheet, messaging bot, agent) posts a deal. */
export const createFromWebhook = internalMutation({
  args: {
    shopSlug: v.string(),
    title: v.string(),
    detail: v.string(),
    pct: v.number(),
    endsAt: v.number(),
    source: v.optional(dealSource),
  },
  handler: async (ctx, args) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", args.shopSlug))
      .unique();
    if (!shop) throw new Error(`unknown shop: ${args.shopSlug}`);

    return await ctx.db.insert("deals", {
      shopId: shop._id,
      title: args.title,
      detail: args.detail,
      pct: args.pct,
      startsAt: Date.now(),
      endsAt: args.endsAt,
      source: args.source ?? "webhook",
      active: true,
    });
  },
});

/** Cron target: retire anything past its end time or used up to its cap. */
export const expire = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const active = await ctx.db
      .query("deals")
      .withIndex("by_active", (q) => q.eq("active", true))
      .collect();
    const due = active.filter((deal) => {
      if (deal.endsAt <= now) return true;
      const limit = deal.redemptionLimit ?? null;
      return limit !== null && (deal.redeemed ?? 0) >= limit;
    });
    for (const deal of due) {
      await ctx.db.patch(deal._id, {
        active: false,
        endsAt: Math.min(deal.endsAt, now),
      });
    }
    return due.length;
  },
});
