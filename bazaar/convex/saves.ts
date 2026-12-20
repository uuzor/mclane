import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const list = query({
  args: { deviceId: v.string() },
  handler: async (ctx, { deviceId }) => {
    const rows = await ctx.db
      .query("saves")
      .withIndex("by_device", (q) => q.eq("deviceId", deviceId))
      .collect();
    const shops = await Promise.all(rows.map((row) => ctx.db.get(row.shopId)));
    return shops.flatMap((shop) => (shop ? [shop.slug] : []));
  },
});

export const set = mutation({
  args: { shopSlug: v.string(), deviceId: v.string(), saved: v.boolean() },
  handler: async (ctx, { shopSlug, deviceId, saved }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", shopSlug))
      .unique();
    if (!shop) throw new Error(`unknown shop: ${shopSlug}`);

    const existing = await ctx.db
      .query("saves")
      .withIndex("by_device_shop", (q) => q.eq("deviceId", deviceId).eq("shopId", shop._id))
      .unique();

    if (!saved) {
      if (existing) await ctx.db.delete(existing._id);
      return false;
    }
    if (!existing) await ctx.db.insert("saves", { shopId: shop._id, deviceId });
    return true;
  },
});
