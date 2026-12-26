import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { viewerId, visibleTo } from "./lib/moderation";

const MAX_TEXT = 500;

/**
 * `shops.rating` and `shops.reviews` are caches over published reviews. Every
 * write that changes a review calls this, so the map, the shop page and the
 * dashboard can never disagree with the review rows.
 */
export async function recomputeShopRating(ctx: MutationCtx, shopId: Id<"shops">) {
  const published = await ctx.db
    .query("reviews")
    .withIndex("by_shop_status", (q) => q.eq("shopId", shopId).eq("status", "published"))
    .collect();

  const count = published.length;
  const rating = count
    ? Math.round((published.reduce((sum, row) => sum + row.rating, 0) / count) * 10) / 10
    : 0;

  await ctx.db.patch(shopId, { rating, reviews: count });
  return { rating, count };
}

async function ownerOf(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  return identity?.subject ?? null;
}

/** Only a confirmed or completed booking can be reviewed, once, by its buyer. */
export const add = mutation({
  args: {
    bookingId: v.id("bookings"),
    deviceId: v.string(),
    authorName: v.optional(v.string()),
    rating: v.number(),
    text: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("That booking no longer exists");

    const status = booking.status ?? "pending";
    if (status !== "confirmed" && status !== "completed") {
      throw new Error("You can review a shop once it confirms your booking");
    }

    const identity = await ctx.auth.getUserIdentity();
    const mine =
      booking.deviceId === args.deviceId || (identity && booking.buyerId === identity.subject);
    if (!mine) throw new Error("That booking is not yours");

    const existing = await ctx.db
      .query("reviews")
      .withIndex("by_booking", (q) => q.eq("bookingId", args.bookingId))
      .first();
    if (existing) throw new Error("You already reviewed this booking");

    const rating = Math.round(args.rating);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      throw new Error("Pick a rating from 1 to 5");
    }

    const text = args.text?.trim().slice(0, MAX_TEXT) || undefined;
    const authorName =
      args.authorName?.trim().slice(0, 60) || booking.customerName?.trim().slice(0, 60) || "Bazaar buyer";

    const id = await ctx.db.insert("reviews", {
      shopId: booking.shopId,
      bookingId: args.bookingId,
      deviceId: booking.deviceId,
      buyerId: identity?.subject ?? booking.buyerId,
      authorName,
      rating,
      text,
      createdAt: Date.now(),
      status: "published",
    });

    await recomputeShopRating(ctx, booking.shopId);
    return id;
  },
});

/** Summary, star distribution and published reviews for a shop page. */
export const forShop = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!shop) return null;
    if (!visibleTo(shop, await viewerId(ctx))) return null;

    const rows = await ctx.db
      .query("reviews")
      .withIndex("by_shop_status", (q) => q.eq("shopId", shop._id).eq("status", "published"))
      .order("desc")
      .collect();

    const distribution = [0, 0, 0, 0, 0];
    for (const row of rows) distribution[5 - row.rating] += 1;

    return {
      average: shop.rating,
      count: rows.length,
      distribution,
      items: rows.slice(0, 30).map((row) => ({
        id: row._id,
        authorName: row.authorName,
        rating: row.rating,
        text: row.text ?? "",
        at: row.createdAt,
        itemName: "",
      })),
    };
  },
});

/** The reviews this device already wrote, so the buyer sees "Reviewed" not a second form. */
export const mine = query({
  args: { deviceId: v.optional(v.string()) },
  handler: async (ctx, { deviceId }) => {
    const identity = await ctx.auth.getUserIdentity();
    const byDevice = deviceId
      ? await ctx.db
          .query("reviews")
          .withIndex("by_device", (q) => q.eq("deviceId", deviceId))
          .collect()
      : [];
    const all = new Map(byDevice.map((row) => [row._id, row]));
    if (identity) {
      const rows = await ctx.db
        .query("reviews")
        .withIndex("by_buyer", (q) => q.eq("buyerId", identity.subject))
        .collect();
      for (const row of rows) all.set(row._id, row);
    }
    return Array.from(all.values()).map((row) => ({
      id: row._id,
      bookingId: row.bookingId,
      rating: row.rating,
      text: row.text ?? "",
      status: row.status,
      at: row.createdAt,
    }));
  },
});

/** Every review on the signed-in seller's shops, newest first. */
export const forSeller = query({
  args: {},
  handler: async (ctx) => {
    const ownerId = await ownerOf(ctx);
    if (!ownerId) return [];

    const shops = await ctx.db
      .query("shops")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", ownerId))
      .collect();

    const out: {
      id: Id<"reviews">;
      shopId: Id<"shops">;
      shopName: string;
      authorName: string;
      rating: number;
      text: string;
      status: "published" | "hidden";
      at: number;
    }[] = [];

    for (const shop of shops) {
      const rows = await ctx.db
        .query("reviews")
        .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
        .order("desc")
        .collect();
      for (const row of rows) {
        out.push({
          id: row._id,
          shopId: shop._id,
          shopName: shop.name,
          authorName: row.authorName,
          rating: row.rating,
          text: row.text ?? "",
          status: row.status,
          at: row.createdAt,
        });
      }
    }

    return out.sort((a, b) => b.at - a.at);
  },
});

/** The shop owner hides a review (abuse, spam) without deleting the record. */
export const setVisibility = mutation({
  args: {
    reviewId: v.id("reviews"),
    status: v.union(v.literal("published"), v.literal("hidden")),
  },
  handler: async (ctx, { reviewId, status }) => {
    const ownerId = await ownerOf(ctx);
    if (!ownerId) throw new Error("Sign in to manage your shop");

    const review = await ctx.db.get(reviewId);
    if (!review) throw new Error("Review not found");
    const shop = await ctx.db.get(review.shopId);
    if (!shop || shop.ownerId !== ownerId) throw new Error("That shop is not yours");

    await ctx.db.patch(reviewId, { status });
    await recomputeShopRating(ctx, review.shopId);
    return true;
  },
});

/** The author withdraws their own review. */
export const remove = mutation({
  args: { reviewId: v.id("reviews"), deviceId: v.optional(v.string()) },
  handler: async (ctx, { reviewId, deviceId }) => {
    const review = await ctx.db.get(reviewId);
    if (!review) return false;
    const identity = await ctx.auth.getUserIdentity();
    const mine =
      (deviceId && review.deviceId === deviceId) || (identity && review.buyerId === identity.subject);
    if (!mine) throw new Error("That review is not yours");

    await ctx.db.delete(reviewId);
    await recomputeShopRating(ctx, review.shopId);
    return true;
  },
});
