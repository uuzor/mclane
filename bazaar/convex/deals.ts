import { internalMutation, query } from "./_generated/server";
import { v } from "convex/values";
import { dealSource } from "./schema";
import { viewerId, visibleTo } from "./lib/moderation";

export const live = query({
  args: { shopId: v.id("shops") },
  handler: async (ctx, { shopId }) => {
    const shop = await ctx.db.get(shopId);
    if (!shop || !visibleTo(shop, await viewerId(ctx))) return [];

    const now = Date.now();
    const deals = await ctx.db
      .query("deals")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .collect();
    return deals
      .filter((d) => d.active && d.endsAt > now)
      .map((d) => ({ id: d._id, title: d.title, detail: d.detail, pct: d.pct, endsAt: d.endsAt }));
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

/** Cron target: retire anything past its end time so stale promos leave the map. */
export const expire = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const due = await ctx.db
      .query("deals")
      .withIndex("by_active_endsAt", (q) => q.eq("active", true).lt("endsAt", now))
      .collect();
    for (const deal of due) await ctx.db.patch(deal._id, { active: false });
    return due.length;
  },
});
