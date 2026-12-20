import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { adjustStock, isSoldOut } from "./lib/stock";

/**
 * A buyer is either the browser they booked from (deviceId) or, once they sign
 * in, the account (buyerId). Reads merge the two so a request never disappears
 * when the device changes.
 */
async function buyerIds(ctx: QueryCtx | MutationCtx, deviceId?: string) {
  const identity = await ctx.auth.getUserIdentity();
  return {
    deviceId: deviceId?.trim() || null,
    buyerId: identity?.subject ?? null,
  };
}

function isMine(booking: Doc<"bookings">, deviceId: string | null, buyerId: string | null) {
  if (buyerId && booking.buyerId === buyerId) return true;
  if (deviceId && booking.deviceId === deviceId) return true;
  return false;
}

async function rowsFor(ctx: QueryCtx, deviceId: string | null, buyerId: string | null) {
  const seen = new Map<Id<"bookings">, Doc<"bookings">>();
  if (deviceId) {
    const rows = await ctx.db
      .query("bookings")
      .withIndex("by_device", (q) => q.eq("deviceId", deviceId))
      .collect();
    for (const row of rows) seen.set(row._id, row);
  }
  if (buyerId) {
    const rows = await ctx.db
      .query("bookings")
      .withIndex("by_buyer", (q) => q.eq("buyerId", buyerId))
      .collect();
    for (const row of rows) seen.set(row._id, row);
  }
  return Array.from(seen.values()).sort((a, b) => b.at - a.at);
}

/** Every request this buyer can see, newest first, with shop name and slug. */
export const list = query({
  args: { deviceId: v.optional(v.string()) },
  handler: async (ctx, { deviceId }) => {
    const ids = await buyerIds(ctx, deviceId);
    if (!ids.deviceId && !ids.buyerId) return [];
    const rows = await rowsFor(ctx, ids.deviceId, ids.buyerId);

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
          quoteAmount: row.quoteAmount ?? null,
          quoteNote: row.quoteNote ?? null,
          quoteAt: row.quoteAt ?? null,
          declineReason: row.declineReason ?? null,
          confirmedAt: row.confirmedAt ?? null,
          completedAt: row.completedAt ?? null,
          cancelledAt: row.cancelledAt ?? null,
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

    const soldOut = await isSoldOut(ctx, shop._id, args.itemName);
    if (soldOut) throw new Error(`${args.itemName} is sold out — try another item or ask for a quote`);

    // Public endpoint: a scripted client could otherwise fill a seller's queue.
    const since = Date.now() - 10 * 60_000;
    const recent = await ctx.db
      .query("bookings")
      .withIndex("by_device", (q) => q.eq("deviceId", args.deviceId))
      .collect();
    if (recent.filter((row) => row.at > since).length >= 5) {
      throw new Error("Too many requests from this device — try again in a few minutes");
    }

    const identity = await ctx.auth.getUserIdentity();
    return await ctx.db.insert("bookings", {
      shopId: shop._id,
      itemName: args.itemName,
      qty: Math.max(1, Math.min(99, Math.round(args.qty) || 1)),
      kind: args.kind,
      deviceId: args.deviceId,
      at: Date.now(),
      status: "pending",
      customerName: args.customerName?.trim().slice(0, 60) || undefined,
      contact: args.contact?.trim().slice(0, 60) || undefined,
      note: args.note?.trim().slice(0, 300) || undefined,
      buyerId: identity?.subject,
    });
  },
});

/** The buyer backs out. The row stays so the seller's history is intact. */
export const cancel = mutation({
  args: { id: v.id("bookings"), deviceId: v.optional(v.string()) },
  handler: async (ctx, { id, deviceId }) => {
    const booking = await ctx.db.get(id);
    if (!booking) return false;
    const ids = await buyerIds(ctx, deviceId);
    if (!isMine(booking, ids.deviceId, ids.buyerId)) throw new Error("That request is not yours");

    const status = booking.status ?? "pending";
    if (status === "completed" || status === "cancelled") return false;
    if (status === "confirmed") {
      await adjustStock(ctx, booking.shopId, booking.itemName, booking.qty);
    }
    await ctx.db.patch(id, { status: "cancelled", cancelledAt: Date.now() });
    return true;
  },
});

/** Accepting a quote turns it into a confirmed booking at the quoted price. */
export const acceptQuote = mutation({
  args: { id: v.id("bookings"), deviceId: v.optional(v.string()) },
  handler: async (ctx, { id, deviceId }) => {
    const booking = await ctx.db.get(id);
    if (!booking) throw new Error("Request not found");
    const ids = await buyerIds(ctx, deviceId);
    if (!isMine(booking, ids.deviceId, ids.buyerId)) throw new Error("That request is not yours");
    if (!booking.quoteAmount) throw new Error("The shop has not quoted a price yet");
    if ((booking.status ?? "pending") !== "pending") throw new Error("This quote is no longer open");

    await ctx.db.patch(id, { status: "confirmed", confirmedAt: Date.now() });
    return true;
  },
});

/** Called after sign-in so requests made on this browser follow the account. */
export const claimDevice = mutation({
  args: { deviceId: v.string() },
  handler: async (ctx, { deviceId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return 0;
    const rows = await ctx.db
      .query("bookings")
      .withIndex("by_device", (q) => q.eq("deviceId", deviceId))
      .collect();
    const unowned = rows.filter((row) => !row.buyerId);
    await Promise.all(unowned.map((row) => ctx.db.patch(row._id, { buyerId: identity.subject })));
    return unowned.length;
  },
});

/** Delete a request the buyer no longer wants to see (declined, cancelled, done). */
export const remove = mutation({
  args: { id: v.id("bookings"), deviceId: v.optional(v.string()) },
  handler: async (ctx, { id, deviceId }) => {
    const booking = await ctx.db.get(id);
    if (!booking) return false;
    const ids = await buyerIds(ctx, deviceId);
    // Without this, anyone holding an id could cancel a stranger's request.
    if (!isMine(booking, ids.deviceId, ids.buyerId)) throw new Error("That request is not yours");
    await ctx.db.delete(id);
    return true;
  },
});
