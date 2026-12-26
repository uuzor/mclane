import { v } from "convex/values";
import { adjustStock } from "./lib/stock";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { category, kind } from "./schema";
import { logModeration, shopStatus } from "./lib/moderation";

import { enqueueOutbound, quoteBody, replyBody, statusBody } from "./lib/outbound";
import { publicDeal } from "./deals";

/**
 * Seller-side functions. Every call carries the caller's Better Auth JWT, so the
 * owner is `ctx.auth.getUserIdentity().subject` — never an argument. A caller
 * cannot ask for another seller's data by passing an id, which is what made the
 * old `ownerId`/`ownerKey` pair leak when the deployment was public.
 */

const MAX_SHOPS_PER_SELLER = 5;

function slugify(name: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "shop";
}

async function uniqueSlug(ctx: MutationCtx, name: string) {
  const base = slugify(name);
  for (let suffix = 1; suffix < 50; suffix += 1) {
    const candidate = suffix === 1 ? base : `${base}-${suffix}`;
    const taken = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", candidate))
      .unique();
    if (!taken) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** The signed-in seller's Better Auth user id, or a throw. */
async function requireOwner(ctx: MutationCtx | QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Sign in to manage your shop");
  return identity.subject;
}

/** Reads may run before the session resolves; they get an empty result instead of a throw. */
async function optionalOwner(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  return identity?.subject ?? null;
}

async function ownedShop(ctx: MutationCtx | QueryCtx, shopId: Id<"shops">) {
  const ownerId = await requireOwner(ctx);
  const shop = await ctx.db.get(shopId);
  if (!shop) throw new Error("Shop not found");
  if (!shop.ownerId || shop.ownerId !== ownerId) throw new Error("That shop is not yours");
  return shop;
}

async function bookingShop(ctx: MutationCtx, bookingId: Id<"bookings">) {
  const booking = await ctx.db.get(bookingId);
  if (!booking) throw new Error("Request not found");
  const shop = await ownedShop(ctx, booking.shopId);
  return { booking, shop };
}

/** Bump a deal's redemption count and close it when it hits its cap. */
async function countRedemption(ctx: MutationCtx, dealId: Id<"deals">) {
  const deal = await ctx.db.get(dealId);
  if (!deal) return;
  const redeemed = (deal.redeemed ?? 0) + 1;
  const limit = deal.redemptionLimit ?? null;
  await ctx.db.patch(dealId, {
    redeemed,
    ...(limit !== null && redeemed >= limit ? { active: false, endsAt: Date.now() } : {}),
  });
}

function shopSummary(shop: Doc<"shops">) {
  return {
    id: shop._id,
    slug: shop.slug,
    name: shop.name,
    kind: shop.kind,
    category: shop.category,
    city: shop.city,
    neighborhood: shop.neighborhood,
    address: shop.address,
    blurb: shop.blurb,
    phone: shop.phone ?? "",
    open: shop.open,
    close: shop.close,
    rating: shop.rating,
    reviews: shop.reviews,
    source: shop.source ?? "web",
    status: shopStatus(shop),
    rejectionReason: shop.rejectionReason ?? "",
    submittedAt: shop.submittedAt ?? shop._creationTime,
    createdAt: shop._creationTime,
  };
}

/** Everything the signed-in seller owns: shops, their deals and requests. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const ownerId = await optionalOwner(ctx);
    if (!ownerId) return [];
    const shops = await ctx.db
      .query("shops")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", ownerId))
      .collect();

    return await Promise.all(
      shops.map(async (shop) => {
        const [deals, bookings, photoUrl, catalog, channel, outbound] = await Promise.all([
          ctx.db
            .query("deals")
            .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
            .order("desc")
            .collect(),
          ctx.db
            .query("bookings")
            .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
            .order("desc")
            .collect(),
          shop.photoId ? ctx.storage.getUrl(shop.photoId) : Promise.resolve(null),
          ctx.db
            .query("catalogItems")
            .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
            .collect(),
          ctx.db
            .query("sellerChannels")
            .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
            .first(),
          ctx.db
            .query("outboundMessages")
            .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
            .order("desc")
            .collect(),
        ]);

        return {
          ...shopSummary(shop),
          photoUrl,
          channel: channel ? { waId: channel.waId, displayName: channel.displayName ?? null } : null,
          catalog: (
            await Promise.all(
              catalog.map(async (item) => ({
                id: item._id,
                name: item.name,
                price: item.price,
                currency: item.currency,
                unit: item.unit ?? null,
                category: item.category ?? null,
                description: item.description ?? null,
                stock: item.stock ?? null,
                imageUrl: item.imageId ? await ctx.storage.getUrl(item.imageId) : null,
                sortOrder: item.sortOrder ?? null,
                available: item.available,
                source: item.source,
                updatedAt: item.updatedAt,
                priceConfirmedAt: item.priceConfirmedAt ?? null,
              })),
            )
          ).sort((a, b) => {
            const left = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
            const right = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
            if (left !== right) return left - right;
            return a.name.localeCompare(b.name);
          }),
          deals: deals.map((deal) => ({ ...publicDeal(deal, Date.now()) })),
          requests: bookings.map((booking) => ({
            id: booking._id,
            itemName: booking.itemName,
            qty: booking.qty,
            kind: booking.kind,
            status: booking.status ?? "pending",
            customerName: booking.customerName ?? "",
            contact: booking.contact ?? "",
            note: booking.note ?? "",
            reply: booking.reply ?? "",
            at: booking.at,
            repliedAt: booking.repliedAt ?? null,
            quoteAmount: booking.quoteAmount ?? null,
            quoteNote: booking.quoteNote ?? "",
            quoteAt: booking.quoteAt ?? null,
            declineReason: booking.declineReason ?? "",
            confirmedAt: booking.confirmedAt ?? null,
            completedAt: booking.completedAt ?? null,
            cancelledAt: booking.cancelledAt ?? null,
            listPrice: booking.listPrice ?? null,
            unitPrice: booking.unitPrice ?? null,
            dealPct: booking.dealPct ?? null,
            /** What WhatsApp has done with this request's messages. */
            messages: outbound
              .filter((row) => row.bookingId === booking._id)
              .map((row) => ({
                id: row._id,
                kind: row.kind,
                body: row.body,
                status: row.status,
                attempts: row.attempts,
                lastError: row.lastError ?? null,
                provider: row.provider ?? null,
                at: row.createdAt,
                sentAt: row.sentAt ?? null,
              })),
          })),
        };
      }),
    );
  },
});

/** Shops posted from this device before sign-in, now attached to the account. */
export const claimDeviceShops = mutation({
  args: { deviceToken: v.string() },
  handler: async (ctx, { deviceToken }) => {
    const ownerId = await requireOwner(ctx);
    const shops = await ctx.db
      .query("shops")
      .withIndex("by_owner", (q) => q.eq("ownerToken", deviceToken))
      .collect();

    let claimed = 0;
    for (const shop of shops) {
      if (shop.ownerId && shop.ownerId !== ownerId) continue;
      await ctx.db.patch(shop._id, { ownerId });
      claimed += 1;
    }
    return claimed;
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    kind,
    category,
    city: v.string(),
    neighborhood: v.string(),
    address: v.string(),
    blurb: v.string(),
    phone: v.optional(v.string()),
    lat: v.number(),
    lng: v.number(),
    open: v.number(),
    close: v.number(),
  },
  handler: async (ctx, args) => {
    const ownerId = await requireOwner(ctx);
    const existing = await ctx.db
      .query("shops")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", ownerId))
      .collect();
    if (existing.length >= MAX_SHOPS_PER_SELLER) {
      throw new Error(`You can run up to ${MAX_SHOPS_PER_SELLER} shops from one account`);
    }

    const slug = await uniqueSlug(ctx, args.name);
    const id = await ctx.db.insert("shops", {
      slug,
      name: args.name,
      kind: args.kind,
      category: args.category,
      city: args.city,
      neighborhood: args.neighborhood,
      address: args.address,
      lat: args.lat,
      lng: args.lng,
      rating: 0,
      reviews: 0,
      open: args.open,
      close: args.close,
      blurb: args.blurb,
      tags: [],
      phone: args.phone,
      ownerToken: "account",
      ownerId,
      status: "pending",
      submittedAt: Date.now(),
    });
    await logModeration(ctx, { shopId: id, action: "submit", byEmail: "seller" });
    return { id, slug };
  },
});

export const update = mutation({
  args: {
    shopId: v.id("shops"),
    name: v.optional(v.string()),
    neighborhood: v.optional(v.string()),
    address: v.optional(v.string()),
    blurb: v.optional(v.string()),
    phone: v.optional(v.string()),
    open: v.optional(v.number()),
    close: v.optional(v.number()),
  },
  handler: async (ctx, { shopId, ...patch }) => {
    await ownedShop(ctx, shopId);
    const next = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    );
    await ctx.db.patch(shopId, next);
    return true;
  },
});

/**
 * Publish a discount. `scope: "items"` ties it to specific catalog ids and an
 * optional quantity, so "3+ yards of ankara at 15% off" is expressible; the
 * request mutation reads the same fields back when it prices a booking.
 */
export const publishDeal = mutation({
  args: {
    shopId: v.id("shops"),
    title: v.string(),
    detail: v.string(),
    pct: v.number(),
    minutes: v.number(),
    scope: v.optional(v.union(v.literal("shop"), v.literal("items"))),
    itemIds: v.optional(v.array(v.id("catalogItems"))),
    minQty: v.optional(v.number()),
    redemptionLimit: v.optional(v.number()),
    /** Epoch ms; a deal scheduled for later stays off the shop page until then. */
    startsAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await ownedShop(ctx, args.shopId);
    const pct = Math.round(args.pct);
    if (!Number.isFinite(pct) || pct < 1 || pct > 90) throw new Error("Pick a discount from 1 to 90%");
    if (args.title.trim().length < 3) throw new Error("Give the deal a title");

    const scope = args.scope === "items" ? "items" : "shop";
    let itemIds: Id<"catalogItems">[] | undefined;
    if (scope === "items") {
      const wanted = [...new Set(args.itemIds ?? [])];
      if (wanted.length === 0) throw new Error("Pick the items this deal covers");
      for (const itemId of wanted) {
        const item = await ctx.db.get(itemId);
        if (!item || item.shopId !== args.shopId) throw new Error("That item is not in this shop");
      }
      itemIds = wanted;
    }

    const now = Date.now();
    const startsAt = Math.max(now, Math.min(args.startsAt ?? now, now + 60 * 24 * 30 * 60_000));
    const minutes = Math.max(5, Math.min(args.minutes, 60 * 24 * 14));
    return await ctx.db.insert("deals", {
      shopId: args.shopId,
      title: args.title.trim().slice(0, 80),
      detail: args.detail.trim().slice(0, 160),
      pct,
      startsAt,
      endsAt: startsAt + minutes * 60_000,
      source: "app",
      active: true,
      scope,
      ...(itemIds ? { itemIds } : {}),
      minQty: Math.max(1, Math.min(99, Math.round(args.minQty ?? 1))),
      ...(args.redemptionLimit && args.redemptionLimit > 0
        ? { redemptionLimit: Math.min(9999, Math.round(args.redemptionLimit)), redeemed: 0 }
        : {}),
    });
  },
});

export const expireDeal = mutation({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }) => {
    const deal = await ctx.db.get(dealId);
    if (!deal) throw new Error("Deal not found");
    await ownedShop(ctx, deal.shopId);
    await ctx.db.patch(dealId, { active: false, endsAt: Math.min(deal.endsAt, Date.now()) });
    return true;
  },
});

const requestStatus = v.union(
  v.literal("pending"),
  v.literal("confirmed"),
  v.literal("declined"),
  v.literal("completed"),
);

/** Confirm, decline with a reason, or close out a pickup. Timestamps ride along. */
export const setRequestStatus = mutation({
  args: {
    bookingId: v.id("bookings"),
    status: requestStatus,
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { bookingId, status, reason }) => {
    const { booking } = await bookingShop(ctx, bookingId);
    const current = booking.status ?? "pending";
    if (current === "cancelled" && status !== "pending") {
      throw new Error("The buyer cancelled this request");
    }

    const now = Date.now();
    const changed = current !== status;
    // Confirming takes the goods off the shelf; sending the request back puts them back.
    if (status === "confirmed" && current === "pending") {
      await adjustStock(ctx, booking.shopId, booking.itemName, -booking.qty);
    }
    if ((status === "declined" || status === "pending") && current === "confirmed") {
      await adjustStock(ctx, booking.shopId, booking.itemName, booking.qty);
    }
    await ctx.db.patch(bookingId, {
      status,
      ...(status === "confirmed" ? { confirmedAt: now, declineReason: undefined } : {}),
      ...(status === "declined"
        ? { declineReason: reason?.trim().slice(0, 200) || undefined }
        : {}),
      ...(status === "completed"
        ? { completedAt: now, confirmedAt: booking.confirmedAt ?? now }
        : {}),
    });

    // One redemption per confirmed request that was priced by a deal.
    if (status === "confirmed" && current === "pending" && booking.dealId) {
      await countRedemption(ctx, booking.dealId);
    }

    // The buyer hears about it on WhatsApp, through the shop's own channel.
    if (changed && (status === "confirmed" || status === "declined" || status === "completed")) {
      const { shop } = await bookingShop(ctx, bookingId);
      await enqueueOutbound(ctx, {
        shop,
        booking,
        kind: "notification",
        body: statusBody({
          shopName: shop.name,
          itemName: booking.itemName,
          qty: booking.qty,
          status,
          city: shop.city,
          amount: booking.quoteAmount ?? booking.unitPrice ?? null,
          reason,
        }),
      });
    }
    return true;
  },
});

/**
 * Send a price without committing to it: the request stays pending until the
 * buyer accepts, which locks the amount on their side.
 */
export const quote = mutation({
  args: {
    bookingId: v.id("bookings"),
    amount: v.number(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { bookingId, amount, note }) => {
    const { booking, shop } = await bookingShop(ctx, bookingId);
    if ((booking.status ?? "pending") !== "pending") {
      throw new Error("Quotes only go out on pending requests");
    }
    const price = Math.round(amount);
    if (!Number.isFinite(price) || price <= 0) throw new Error("Enter a price above zero");

    await ctx.db.patch(bookingId, {
      quoteAmount: price,
      quoteNote: note?.trim().slice(0, 200) || undefined,
      quoteAt: Date.now(),
    });

    // The buyer gets the same price on WhatsApp, through the shop's channel.
    await enqueueOutbound(ctx, {
      shop,
      booking,
      kind: "quote",
      body: quoteBody({
        shopName: shop.name,
        itemName: booking.itemName,
        qty: booking.qty,
        amount: price,
        city: shop.city,
        note: note?.trim() || undefined,
      }),
    });
    return true;
  },
});

export const replyToRequest = mutation({
  args: { bookingId: v.id("bookings"), reply: v.string() },
  handler: async (ctx, { bookingId, reply }) => {
    const { booking, shop } = await bookingShop(ctx, bookingId);
    const text = reply.trim().slice(0, 800);
    if (text.length < 2) throw new Error("Write a reply first");
    await ctx.db.patch(bookingId, {
      reply: text,
      status: "confirmed",
      repliedAt: Date.now(),
    });
    await enqueueOutbound(ctx, {
      shop,
      booking,
      kind: "reply",
      body: replyBody(shop.name, text),
    });
    return true;
  },
});

/** Close a shop: removes it, its deals and its requests. */
export const remove = mutation({
  args: { shopId: v.id("shops") },
  handler: async (ctx, { shopId }) => {
    await ownedShop(ctx, shopId);
    const [deals, bookings] = await Promise.all([
      ctx.db
        .query("deals")
        .withIndex("by_shop", (q) => q.eq("shopId", shopId))
        .collect(),
      ctx.db
        .query("bookings")
        .withIndex("by_shop", (q) => q.eq("shopId", shopId))
        .collect(),
    ]);
    await Promise.all([
      ...deals.map((deal) => ctx.db.delete(deal._id)),
      ...bookings.map((booking) => ctx.db.delete(booking._id)),
    ]);
    await ctx.db.delete(shopId);
    return true;
  },
});

export const attachPhoto = mutation({
  args: { shopId: v.id("shops"), photoId: v.id("_storage") },
  handler: async (ctx, { shopId, photoId }) => {
    await ownedShop(ctx, shopId);
    await ctx.db.patch(shopId, { photoId });
    return await ctx.storage.getUrl(photoId);
  },
});

/** Add or reprice an item from the dashboard; the WhatsApp agent writes the same table. */
/** `stock <= 0` is sold out, whatever the availability flag says. */
const stockAllowsSale = (stock: number | undefined) => stock === undefined || stock > 0;

export const upsertCatalogItem = mutation({
  args: {
    shopId: v.id("shops"),
    name: v.string(),
    price: v.number(),
    unit: v.optional(v.string()),
    category: v.optional(v.string()),
    description: v.optional(v.string()),
    stock: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await ownedShop(ctx, args.shopId);
    const clean = args.name.trim().slice(0, 80);
    if (!clean) throw new Error("Give the item a name");
    if (!Number.isFinite(args.price) || args.price < 0) throw new Error("Price must be zero or more");

    // An omitted stock means "leave tracking alone", not "untracked": the inline
    // price edit must not restock an item the seller marked sold out.
    const tracksStock = args.stock !== undefined && Number.isFinite(args.stock);
    const stock = tracksStock ? Math.max(0, Math.round(args.stock as number)) : undefined;
    const patch = {
      price: Math.round(args.price),
      unit: args.unit?.trim() || undefined,
      source: "manual" as const,
      updatedAt: Date.now(),
      priceConfirmedAt: Date.now(),
      ...(tracksStock ? { stock, available: stockAllowsSale(stock) } : {}),
    };

    const match = await ctx.db
      .query("catalogItems")
      .withIndex("by_shop_name", (q) => q.eq("shopId", args.shopId).eq("name", clean))
      .first();
    if (match) {
      await ctx.db.patch(match._id, {
        ...patch,
        category: args.category?.trim().slice(0, 40) || match.category,
        description: args.description?.trim().slice(0, 240) || match.description,
      });
      return match._id;
    }
    return ctx.db.insert("catalogItems", {
      shopId: args.shopId,
      name: clean,
      currency: "NGN",
      tags: [],
      category: args.category?.trim().slice(0, 40) || undefined,
      description: args.description?.trim().slice(0, 240) || undefined,
      stock,
      available: stockAllowsSale(stock),
      ...patch,
    });
  },
});

/** Stock stepper in the dashboard. `null` turns tracking off again. */
export const setCatalogStock = mutation({
  args: {
    shopId: v.id("shops"),
    itemId: v.id("catalogItems"),
    stock: v.union(v.number(), v.null()),
  },
  handler: async (ctx, { shopId, itemId, stock }) => {
    await ownedShop(ctx, shopId);
    const item = await ctx.db.get(itemId);
    if (!item || item.shopId !== shopId) throw new Error("Item not found");
    const next =
      stock === null || !Number.isFinite(stock) ? undefined : Math.max(0, Math.round(stock));
    await ctx.db.patch(itemId, {
      stock: next,
      available: stockAllowsSale(next),
      updatedAt: Date.now(),
    });
    return true;
  },
});

/** "Still ₦2,500?" — one tap keeps the feed honest without retyping the price. */
export const confirmPrice = mutation({
  args: { shopId: v.id("shops"), itemId: v.id("catalogItems") },
  handler: async (ctx, { shopId, itemId }) => {
    await ownedShop(ctx, shopId);
    const item = await ctx.db.get(itemId);
    if (!item || item.shopId !== shopId) throw new Error("Item not found");
    await ctx.db.patch(itemId, { priceConfirmedAt: Date.now() });
    return true;
  },
});

export const setCatalogAvailability = mutation({
  args: { shopId: v.id("shops"), itemId: v.id("catalogItems"), available: v.boolean() },
  handler: async (ctx, { shopId, itemId, available }) => {
    await ownedShop(ctx, shopId);
    const item = await ctx.db.get(itemId);
    if (!item || item.shopId !== shopId) throw new Error("Item not found");
    await ctx.db.patch(itemId, { available, updatedAt: Date.now() });
  },
});

export const removeCatalogItem = mutation({
  args: { shopId: v.id("shops"), itemId: v.id("catalogItems") },
  handler: async (ctx, { shopId, itemId }) => {
    await ownedShop(ctx, shopId);
    const item = await ctx.db.get(itemId);
    if (!item || item.shopId !== shopId) throw new Error("Item not found");
    await ctx.db.delete(itemId);
  },
});

/** A WhatsApp seller types the code the bot sent them to attach that shop to this account. */
export const claimByCode = mutation({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const ownerId = await requireOwner(ctx);
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (clean.length < 4) throw new Error("Enter the code from your WhatsApp chat");
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_claimCode", (q) => q.eq("claimCode", clean))
      .first();
    if (!shop) throw new Error("That code does not match a shop");
    if (shop.ownerId && shop.ownerId !== ownerId) {
      throw new Error("That shop is already linked to another account");
    }
    await ctx.db.patch(shop._id, { ownerId, claimCode: undefined });
    return { shopId: shop._id, name: shop.name };
  },
});
