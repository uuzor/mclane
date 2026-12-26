import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { viewerId, visibleTo } from "./lib/moderation";

async function requireOwner(ctx: MutationCtx | QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Sign in to manage your shop");
  return identity.subject;
}

async function ownedItem(ctx: MutationCtx, itemId: Id<"catalogItems">) {
  const ownerId = await requireOwner(ctx);
  const item = await ctx.db.get(itemId);
  if (!item) throw new Error("Item not found");
  const shop = await ctx.db.get(item.shopId);
  if (!shop || shop.ownerId !== ownerId) throw new Error("Item not found");
  return item;
}

/** Public shape of an item: the seller dashboard and the shop page read the same fields. */
async function publicItem(ctx: QueryCtx, item: Doc<"catalogItems">) {
  return {
    id: item._id,
    name: item.name,
    price: item.price,
    currency: item.currency,
    unit: item.unit ?? null,
    category: item.category ?? null,
    description: item.description ?? null,
    stock: item.stock ?? null,
    available: item.available,
    imageUrl: item.imageId ? await ctx.storage.getUrl(item.imageId) : null,
    sortOrder: item.sortOrder ?? null,
    source: item.source,
    updatedAt: item.updatedAt,
    /** Freshness of the price itself; the feed ranks on it and the shop page shows it. */
    priceConfirmedAt: item.priceConfirmedAt ?? item.updatedAt,
  };
}

const bySort = (a: { sortOrder: number | null; name: string }, b: typeof a) => {
  const left = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
  const right = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
  if (left !== right) return left - right;
  return a.name.localeCompare(b.name);
};

/**
 * Everything a shop sells, live. Public because prices on the shop page are public,
 * exactly like the WhatsApp `/catalog` read the bot uses.
 */
export const forShop = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!shop) return { items: [], categories: [], updatedAt: 0 };
    if (!visibleTo(shop, await viewerId(ctx))) return { items: [], categories: [], updatedAt: 0 };

    const rows = await ctx.db
      .query("catalogItems")
      .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
      .collect();
    const items = (await Promise.all(rows.map((row) => publicItem(ctx, row)))).sort(bySort);
    const categories = [...new Set(items.map((item) => item.category).filter(Boolean))] as string[];
    return {
      items,
      categories,
      updatedAt: items.reduce((latest, item) => Math.max(latest, item.updatedAt), 0),
    };
  },
});

export const attachImage = mutation({
  args: { itemId: v.id("catalogItems"), imageId: v.id("_storage") },
  handler: async (ctx, { itemId, imageId }) => {
    const item = await ownedItem(ctx, itemId);
    await ctx.db.patch(item._id, { imageId, updatedAt: Date.now() });
    return await ctx.storage.getUrl(imageId);
  },
});

export const removeImage = mutation({
  args: { itemId: v.id("catalogItems") },
  handler: async (ctx, { itemId }) => {
    const item = await ownedItem(ctx, itemId);
    await ctx.db.patch(item._id, { imageId: undefined, updatedAt: Date.now() });
    return true;
  },
});

/** Drag order in the dashboard: the ids arrive in the order the seller wants them. */
export const reorder = mutation({
  args: { itemIds: v.array(v.id("catalogItems")) },
  handler: async (ctx, { itemIds }) => {
    const ownerId = await requireOwner(ctx);
    const now = Date.now();
    for (const [index, itemId] of itemIds.entries()) {
      const item = await ctx.db.get(itemId);
      if (!item) continue;
      const shop = await ctx.db.get(item.shopId);
      if (!shop || shop.ownerId !== ownerId) throw new Error("Item not found");
      await ctx.db.patch(itemId, { sortOrder: index, updatedAt: now });
    }
    return itemIds.length;
  },
});

/** Bulk price change: set every selected item to a value, or move it by a percentage. */
export const bulkPrice = mutation({
  args: {
    shopId: v.id("shops"),
    itemIds: v.array(v.id("catalogItems")),
    mode: v.union(v.literal("set"), v.literal("percent")),
    value: v.number(),
  },
  handler: async (ctx, { shopId, itemIds, mode, value }) => {
    const ownerId = await requireOwner(ctx);
    const shop = await ctx.db.get(shopId);
    if (!shop || shop.ownerId !== ownerId) throw new Error("Shop not found");
    if (!Number.isFinite(value)) throw new Error("Enter a price or percentage");
    if (mode === "percent" && (value <= -100 || value > 500)) {
      throw new Error("Percentage must be between -99 and 500");
    }
    if (mode === "set" && value < 0) throw new Error("Price must be zero or more");

    const now = Date.now();
    let changed = 0;
    for (const itemId of itemIds) {
      const item = await ctx.db.get(itemId);
      if (!item || item.shopId !== shopId) continue;
      const price =
        mode === "set" ? Math.round(value) : Math.max(0, Math.round(item.price * (1 + value / 100)));
      if (price === item.price) continue;
      await ctx.db.patch(itemId, { price, updatedAt: now });
      changed += 1;
    }
    return changed;
  },
});
