import { internalMutation, query, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { category, dealSource } from "./schema";
import { isApproved, viewerId, visibleTo } from "./lib/moderation";
import { dealLive, dealPrice, redemptionsLeft } from "./lib/pricing";
import { rankOffers } from "./lib/offers";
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
    /** Item names, so the agent never needs internal ids from the conversation. */
    itemNames: v.optional(v.array(v.string())),
    minQty: v.optional(v.number()),
    source: v.optional(dealSource),
  },
  handler: async (ctx, args) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", args.shopSlug))
      .unique();
    if (!shop) throw new Error(`unknown shop: ${args.shopSlug}`);

    const wantedItems = (args.itemNames ?? []).map((name) => name.trim().toLowerCase()).filter(Boolean);
    const itemIds = [];
    if (wantedItems.length > 0) {
      const catalog = await ctx.db
        .query("catalogItems")
        .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
        .collect();
      for (const name of wantedItems) {
        const match = catalog.find((item) => item.name.trim().toLowerCase() === name);
        if (!match) throw new Error(`unknown item on ${args.shopSlug}: ${name}`);
        itemIds.push(match._id);
      }
    }

    return await ctx.db.insert("deals", {
      shopId: shop._id,
      title: args.title,
      detail: args.detail,
      pct: args.pct,
      startsAt: Date.now(),
      endsAt: args.endsAt,
      ...(itemIds.length > 0 ? { scope: "items" as const, itemIds } : {}),
      ...(args.minQty && args.minQty > 1 ? { minQty: Math.round(args.minQty) } : {}),
      source: args.source ?? "webhook",
      active: true,
    });
  },
});

/** The agent ending an offer early, e.g. "the lace is sold out, stop the deal". */
export const endFromWebhook = internalMutation({
  args: { shopSlug: v.string(), dealId: v.string() },
  handler: async (ctx, { shopSlug, dealId }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", shopSlug))
      .unique();
    if (!shop) throw new Error(`unknown shop: ${shopSlug}`);
    const id = ctx.db.normalizeId("deals", dealId);
    const deal = id ? await ctx.db.get(id) : null;
    if (!deal || deal.shopId !== shop._id) throw new Error(`no such deal on ${shopSlug}: ${dealId}`);
    await ctx.db.patch(deal._id, { active: false });
    return deal._id;
  },
});

/** A shop's own photo, else its first item photo. Absolute, so it works as a share image. */
async function shopCover(ctx: QueryCtx, shop: Doc<"shops">, items: Doc<"catalogItems">[]) {
  if (shop.photoId) return await ctx.storage.getUrl(shop.photoId);
  const withPhoto = items
    .filter((item) => item.imageId)
    .sort((a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999))[0];
  return withPhoto?.imageId ? await ctx.storage.getUrl(withPhoto.imageId) : null;
}

function itemBrief(item: Doc<"catalogItems">, pct: number) {
  return {
    name: item.name,
    price: item.price,
    unit: item.unit ?? null,
    dealPrice: dealPrice(item.price, pct),
    /** Rows written before freshness existed fall back to the last edit. */
    priceConfirmedAt: item.priceConfirmedAt ?? item.updatedAt,
  };
}

/** Only an item-scoped deal has a headline item: a shop-wide one is advertised "from" a price. */
function offerItem(deal: Doc<"deals">, items: Doc<"catalogItems">[]) {
  if (deal.scope !== "items" || !deal.itemIds?.length) return null;
  const inScope = items.filter((item) => deal.itemIds?.includes(item._id));
  const usable = inScope.filter((item) => item.available);
  const pool = usable.length > 0 ? usable : inScope;
  return [...pool].sort(
    (a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999) || a.price - b.price,
  )[0];
}

/** The cheapest item a shop-wide discount lands on — the "from ₦x" a buyer reads. */
function cheapestItem(items: Doc<"catalogItems">[]) {
  const usable = items.filter((item) => item.available);
  const pool = usable.length > 0 ? usable : items;
  return pool.length > 0 ? [...pool].sort((a, b) => a.price - b.price)[0] : null;
}

/**
 * The offers feed. Fresh prices first, then the deepest discount: the ordering a
 * buyer learns to trust, and the reason a seller keeps their prices current.
 */
export const feed = query({
  args: {
    city: v.optional(v.string()),
    category: v.optional(category),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { city, category: wanted, limit }) => {
    const now = Date.now();
    const shops = (
      city
        ? await ctx.db
            .query("shops")
            .withIndex("by_city", (q) => q.eq("city", city))
            .collect()
        : await ctx.db.query("shops").collect()
    ).filter(isApproved);

    const rows = [];
    for (const shop of shops) {
      if (wanted && shop.category !== wanted) continue;
      const deals = await ctx.db
        .query("deals")
        .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
        .collect();
      const live = deals.filter(
        (deal) => deal.active && deal.endsAt > now && deal.startsAt <= now,
      );
      if (live.length === 0) continue;

      const items = await ctx.db
        .query("catalogItems")
        .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
        .collect();
      const coverUrl = await shopCover(ctx, shop, items);

      for (const deal of live) {
        const item = offerItem(deal, items);
        const brief = item ? itemBrief(item, deal.pct) : null;
        const cheap = item ? null : cheapestItem(items);
        rows.push({
          id: deal._id,
          title: deal.title,
          detail: deal.detail,
          pct: deal.pct,
          scope: deal.scope ?? ("shop" as const),
          minQty: deal.minQty ?? 1,
          remaining: redemptionsLeft(deal),
          startsAt: deal.startsAt,
          endsAt: deal.endsAt,
          // Ranking keys, read by `rankOffers` and by the UI.
          rating: shop.rating,
          confirmedAt: brief?.priceConfirmedAt ?? cheap?.priceConfirmedAt ?? cheap?.updatedAt ?? null,
          item: brief,
          fromPrice: cheap ? dealPrice(cheap.price, deal.pct) : null,
          shop: {
            slug: shop.slug,
            name: shop.name,
            kind: shop.kind,
            category: shop.category,
            city: shop.city,
            neighborhood: shop.neighborhood,
            phone: shop.phone ?? null,
            open: shop.open,
            close: shop.close,
            coverUrl,
            items: items.length,
          },
          offers: live.length,
        });
      }
    }

    return rankOffers(rows, now).slice(0, limit ?? 60);
  },
});

/** One offer, for the page a seller pastes into their WhatsApp status. */
export const byId = query({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const dealId = ctx.db.normalizeId("deals", id);
    if (!dealId) return null;
    const deal = await ctx.db.get(dealId);
    if (!deal) return null;
    const shop = await ctx.db.get(deal.shopId);
    if (!shop || !visibleTo(shop, await viewerId(ctx))) return null;

    const items = await ctx.db
      .query("catalogItems")
      .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
      .collect();
    const item = offerItem(deal, items);
    const cheap = item ? null : cheapestItem(items);
    const now = Date.now();

    return {
      id: deal._id,
      title: deal.title,
      detail: deal.detail,
      pct: deal.pct,
      scope: deal.scope ?? ("shop" as const),
      minQty: deal.minQty ?? 1,
      remaining: redemptionsLeft(deal),
      redemptionLimit: deal.redemptionLimit ?? null,
      startsAt: deal.startsAt,
      endsAt: deal.endsAt,
      live: dealLive(deal, now),
      rating: shop.rating,
      confirmedAt: item
        ? (item.priceConfirmedAt ?? item.updatedAt)
        : (cheap?.priceConfirmedAt ?? cheap?.updatedAt ?? null),
      item: item ? itemBrief(item, deal.pct) : null,
      fromPrice: cheap ? dealPrice(cheap.price, deal.pct) : null,
      offers: items.length,
      shop: {
        slug: shop.slug,
        name: shop.name,
        kind: shop.kind,
        category: shop.category,
        city: shop.city,
        neighborhood: shop.neighborhood,
        address: shop.address,
        hours: shop.hours ?? null,
        phone: shop.phone ?? null,
        open: shop.open,
        close: shop.close,
        blurb: shop.blurb,
        coverUrl: await shopCover(ctx, shop, items),
        items: items.length,
      },
    };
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
