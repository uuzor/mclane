import { mutation } from "./_generated/server";
import { v } from "convex/values";

/** Short-lived upload URL for a shop photo. The client POSTs the file to it. */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => await ctx.storage.generateUploadUrl(),
});

export const attachPhoto = mutation({
  args: { shopSlug: v.string(), photoId: v.id("_storage") },
  handler: async (ctx, { shopSlug, photoId }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", shopSlug))
      .unique();
    if (!shop) throw new Error(`unknown shop: ${shopSlug}`);
    await ctx.db.patch(shop._id, { photoId });
    return await ctx.storage.getUrl(photoId);
  },
});
