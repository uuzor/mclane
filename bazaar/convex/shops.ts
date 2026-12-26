import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { category, kind } from "./schema";
import { isApproved, shopStatus, viewerId, visibleTo } from "./lib/moderation";

/** The shop's own photo, else the first item photo: a shelf beats a stock illustration. */
async function shopCoverUrl(ctx: QueryCtx, shop: Doc<"shops">) {
  if (shop.photoId) return await ctx.storage.getUrl(shop.photoId);
  const items = await ctx.db
    .query("catalogItems")
    .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
    .collect();
  const withPhoto = items
    .filter((item) => item.imageId)
    .sort((a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999))[0];
  return withPhoto?.imageId ? await ctx.storage.getUrl(withPhoto.imageId) : null;
}

const shopOut = async (ctx: QueryCtx, shop: Doc<"shops">, deals: Doc<"deals">[]) => ({
  id: shop.slug,
  name: shop.name,
  kind: shop.kind,
  category: shop.category,
  city: shop.city,
  neighborhood: shop.neighborhood,
  address: shop.address,
  lat: shop.lat,
  lng: shop.lng,
  rating: shop.rating,
  reviews: shop.reviews,
  hours: { open: shop.open, close: shop.close },
  blurb: shop.blurb,
  tags: shop.tags,
  phone: shop.phone,
  photoUrl: shop.photoId ? await ctx.storage.getUrl(shop.photoId) : null,
  coverUrl: await shopCoverUrl(ctx, shop),
  deals: deals.map((d) => ({
    id: d._id,
    title: d.title,
    detail: d.detail,
    pct: d.pct,
    endsAt: d.endsAt,
  })),
});

/** Every shop with its live deals. Realtime: the map re-renders on each change. */
export const list = query({
  args: { city: v.optional(v.string()) },
  handler: async (ctx, { city }) => {
    const now = Date.now();
    const shops = city
      ? await ctx.db
          .query("shops")
          .withIndex("by_city", (q) => q.eq("city", city))
          .collect()
      : await ctx.db.query("shops").collect();

    return await Promise.all(
      shops
        .filter(isApproved)
        .map(async (shop) => {
          const deals = await ctx.db
            .query("deals")
            .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
            .collect();
          const live = deals.filter((d) => d.active && d.endsAt > now);
          return shopOut(ctx, shop, live);
        }),
    );
  },
});

/** Full-text search over shop names, scoped to a city. */
export const search = query({
  args: { term: v.string(), city: v.optional(v.string()) },
  handler: async (ctx, { term, city }) => {
    const now = Date.now();
    const shops = await ctx.db
      .query("shops")
      .withSearchIndex("search_name", (q) =>
        city ? q.search("name", term).eq("city", city) : q.search("name", term),
      )
      .take(25);
    return await Promise.all(
      shops
        .filter(isApproved)
        .map(async (shop) => {
          const deals = await ctx.db
            .query("deals")
            .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
            .collect();
          return shopOut(ctx, shop, deals.filter((d) => d.active && d.endsAt > now));
        }),
    );
  },
});

/**
 * One shop by slug, for the shop page. Approved shops are public; a shop still in
 * review is returned only to its owner, which is what makes the preview possible.
 */
export const bySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!shop) return null;
    const viewer = await viewerId(ctx);
    if (!visibleTo(shop, viewer)) return null;

    const now = Date.now();
    const deals = await ctx.db
      .query("deals")
      .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
      .collect();
    const live = deals.filter((d) => d.active && d.endsAt > now);
    return {
      ...(await shopOut(ctx, shop, live)),
      status: shopStatus(shop),
      rejectionReason: shop.rejectionReason ?? null,
    };
  },
});

/** A seller publishes a shop and its first deal from the app. */
export const post = mutation({
  args: {
    slug: v.string(),
    name: v.string(),
    kind,
    category,
    city: v.string(),
    neighborhood: v.string(),
    address: v.string(),
    lat: v.number(),
    lng: v.number(),
    blurb: v.string(),
    tags: v.array(v.string()),
    phone: v.optional(v.string()),
    ownerToken: v.string(),
    deal: v.object({
      title: v.string(),
      detail: v.string(),
      pct: v.number(),
      endsAt: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();

    const shopId =
      existing?._id ??
      (await ctx.db.insert("shops", {
        slug: args.slug,
        name: args.name,
        kind: args.kind,
        category: args.category,
        city: args.city,
        neighborhood: args.neighborhood,
        address: args.address,
        lat: args.lat,
        lng: args.lng,
        rating: 5,
        reviews: 0,
        open: 0,
        close: 24,
        blurb: args.blurb,
        tags: args.tags,
        phone: args.phone,
        ownerToken: args.ownerToken,
        status: "pending",
        submittedAt: Date.now(),
      }));

    await ctx.db.insert("deals", {
      shopId,
      title: args.deal.title,
      detail: args.deal.detail,
      pct: args.deal.pct,
      startsAt: Date.now(),
      endsAt: args.deal.endsAt,
      source: "app",
      active: true,
    });

    return args.slug;
  },
});

/** One-time import of the bundled catalog into an empty deployment. */
export const seed = mutation({
  args: {
    shops: v.array(
      v.object({
        slug: v.string(),
        name: v.string(),
        kind,
        category,
        city: v.string(),
        neighborhood: v.string(),
        address: v.string(),
        lat: v.number(),
        lng: v.number(),
        rating: v.number(),
        reviews: v.number(),
        open: v.number(),
        close: v.number(),
        blurb: v.string(),
        tags: v.array(v.string()),
        deals: v.array(
          v.object({
            title: v.string(),
            detail: v.string(),
            pct: v.number(),
            endsInMin: v.number(),
          }),
        ),
      }),
    ),
  },
  handler: async (ctx, { shops }) => {
    const already = await ctx.db.query("shops").first();
    if (already) return 0;

    const now = Date.now();
    for (const shop of shops) {
      const { deals, ...rest } = shop;
      const shopId = await ctx.db.insert("shops", {
        ...rest,
        ownerToken: "seed",
        status: "approved",
        submittedAt: now,
        reviewedAt: now,
        reviewedBy: "seed",
      });
      for (const deal of deals) {
        await ctx.db.insert("deals", {
          shopId,
          title: deal.title,
          detail: deal.detail,
          pct: deal.pct,
          startsAt: now,
          endsAt: now + deal.endsInMin * 60_000,
          source: "seed",
          active: true,
        });
      }
    }
    return shops.length;
  },
});

/** Public, realtime read of a shop's live catalog. Prices are public, as with deals. */
export const catalogBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!shop || !isApproved(shop)) return [];
    const items = await ctx.db
      .query("catalogItems")
      .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
      .collect();
    return items.map((item) => ({
      name: item.name,
      price: item.price,
      currency: item.currency,
      unit: item.unit ?? null,
      available: item.available,
      source: item.source,
    }));
  },
});
