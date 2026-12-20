import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const list = query({
  args: { deviceId: v.string() },
  handler: async (ctx, { deviceId }) => {
    const rows = await ctx.db
      .query("bookings")
      .withIndex("by_device", (q) => q.eq("deviceId", deviceId))
      .order("desc")
      .collect();

    return await Promise.all(
      rows.map(async (row) => {
        const shop = await ctx.db.get(row.shopId);
        return {
          id: row._id,
          shopId: shop?.slug ?? "",
          shopName: shop?.name ?? "Shop",
          itemName: row.itemName,
          qty: row.qty,
          kind: row.kind,
          at: row.at,
          status: row.status ?? "pending",
          reply: row.reply ?? null,
          repliedAt: row.repliedAt ?? null,
        };
      }),
    );
  },
});

export const add = mutation({
  args: {
    shopSlug: v.string(),
    itemName: v.string(),
    qty: v.number(),
    kind: v.union(v.literal("reserve"), v.literal("quote")),
    deviceId: v.string(),
    customerName: v.optional(v.string()),
    contact: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", args.shopSlug))
      .unique();
    if (!shop) throw new Error(`unknown shop: ${args.shopSlug}`);
    if (!args.deviceId.trim()) throw new Error("missing device id");

    // Public endpoint: a scripted client could otherwise fill a seller's queue.
    const since = Date.now() - 10 * 60_000;
    const recent = await ctx.db
      .query("bookings")
      .withIndex("by_device", (q) => q.eq("deviceId", args.deviceId))
      .collect();
    if (recent.filter((row) => row.at > since).length >= 5) {
      throw new Error("Too many requests from this device — try again in a few minutes");
    }

    return await ctx.db.insert("bookings", {
      shopId: shop._id,
      itemName: args.itemName,
      qty: Math.max(1, Math.min(99, Math.round(args.qty) || 1)),
      kind: args.kind,
      deviceId: args.deviceId,
      at: Date.now(),
      customerName: args.customerName?.trim().slice(0, 60) || undefined,
      contact: args.contact?.trim().slice(0, 60) || undefined,
      note: args.note?.trim().slice(0, 300) || undefined,
    });
  },
});

export const remove = mutation({
  args: { id: v.id("bookings"), deviceId: v.string() },
  handler: async (ctx, { id, deviceId }) => {
    const booking = await ctx.db.get(id);
    if (!booking) return false;
    // Without this, anyone holding an id could cancel a stranger's request.
    if (!deviceId || booking.deviceId !== deviceId) throw new Error("That request is not yours");
    await ctx.db.delete(id);
    return true;
  },
});
