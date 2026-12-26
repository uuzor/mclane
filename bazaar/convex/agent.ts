import { v } from "convex/values";
import type { MutationCtx } from "./_generated/server";
import { internalMutation, internalQuery, query } from "./_generated/server";
import { category, kind } from "./schema";
import { claimOutbound, markOutboundFailed, markOutboundSent } from "./lib/outbound";

/**
 * Backend for the WhatsApp seller agent. The agent service reaches these through
 * the `/agent` HTTP action, authenticated with `BAZAAR_AGENT_KEY`; nothing here is
 * callable from a browser.
 */

const MAX_DRAFT_SHOPS_PER_CHANNEL = 3;

const CITY_CENTROIDS: Record<string, { lat: number; lng: number }> = {
  lagos: { lat: 6.5244, lng: 3.3792 },
  abuja: { lat: 9.0765, lng: 7.3986 },
  "port harcourt": { lat: 4.8156, lng: 7.0498 },
  accra: { lat: 5.6037, lng: -0.187 },
  nairobi: { lat: -1.2921, lng: 36.8219 },
  london: { lat: 51.5072, lng: -0.1276 },
};

/** Deterministic offset so shops without a pin still land in the right city. */
function cityPoint(city: string, seed: string) {
  const centroid = CITY_CENTROIDS[city] ?? CITY_CENTROIDS.lagos;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) % 100_000;
  const offset = (side: number) => (((hash * side) % 100) / 100 - 0.5) * 0.02;
  return { lat: centroid.lat + offset(7), lng: centroid.lng + offset(13) };
}

/** Six characters, no vowels: readable over a phone line, no accidental words. */
function mintClaimCode() {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

function mintOwnerKey() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from((bytes as Uint8Array), (b) => b.toString(16).padStart(2, "0")).join("");
}

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "shop"
  );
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

export const context = internalQuery({
  args: { waId: v.string() },
  handler: async (ctx, { waId }) => {
    const channel = await ctx.db
      .query("sellerChannels")
      .withIndex("by_waId", (q) => q.eq("waId", waId))
      .unique();
    const session = await ctx.db
      .query("onboardingSessions")
      .withIndex("by_waId", (q) => q.eq("waId", waId))
      .unique();
    const shop = channel?.shopId ? await ctx.db.get(channel.shopId) : null;
    // The draft can be deleted from the dashboard, so resolve it rather than trusting the id.
    const draftShop = session?.draftShopId ? await ctx.db.get(session.draftShopId) : null;
    const items = shop
      ? await ctx.db
          .query("catalogItems")
          .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
          .collect()
      : [];
    return { channel, session, shop, draftShop, items };
  },
});

export const shopBySlug = internalQuery({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) =>
    ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique(),
});

export const shopById = internalQuery({
  args: { shopId: v.id("shops") },
  handler: async (ctx, { shopId }) => ctx.db.get(shopId),
});

export const touchChannel = internalMutation({
  args: {
    waId: v.string(),
    phone: v.optional(v.string()),
    displayName: v.optional(v.string()),
  },
  handler: async (ctx, { waId, phone, displayName }) => {
    const existing = await ctx.db
      .query("sellerChannels")
      .withIndex("by_waId", (q) => q.eq("waId", waId))
      .unique();
    const now = Date.now();
    if (!existing) {
      return ctx.db.insert("sellerChannels", {
        waId,
        phone,
        displayName,
        status: "active",
        consentAt: now,
        lastSeenAt: now,
      });
    }
    await ctx.db.patch(existing._id, {
      lastSeenAt: now,
      ...(phone ? { phone } : {}),
      ...(displayName ? { displayName } : {}),
    });
    return existing._id;
  },
});

/** Idempotent: a redelivered WhatsApp message returns `{ duplicate: true }`. */
export const recordMessage = internalMutation({
  args: {
    waMessageId: v.string(),
    waId: v.string(),
    direction: v.union(v.literal("in"), v.literal("out")),
    type: v.string(),
    body: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const seen = await ctx.db
      .query("waMessages")
      .withIndex("by_waMessageId", (q) => q.eq("waMessageId", args.waMessageId))
      .unique();
    if (seen) return { duplicate: true };
    await ctx.db.insert("waMessages", { ...args, createdAt: Date.now() });
    return { duplicate: false };
  },
});

/**
 * Delivery queue for seller messages. The agent calls `claimOutbound`, sends each
 * row on the shop's WhatsApp channel, then reports `outboundSent` or
 * `outboundFailed`. Convex never needs the agent's address this way.
 */
export const claimOutboundMessages = internalMutation({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => await claimOutbound(ctx, limit ?? 10),
});

export const outboundSent = internalMutation({
  args: { id: v.id("outboundMessages"), provider: v.string() },
  handler: async (ctx, args) => await markOutboundSent(ctx, args),
});

export const outboundFailed = internalMutation({
  args: { id: v.id("outboundMessages"), error: v.string() },
  handler: async (ctx, args) => await markOutboundFailed(ctx, args),
});

export const saveSession = internalMutation({
  args: {
    waId: v.string(),
    step: v.string(),
    answers: v.any(),
    status: v.union(
      v.literal("active"),
      v.literal("draft_ready"),
      v.literal("published"),
      v.literal("abandoned"),
    ),
    turn: v.number(),
    draftShopId: v.optional(v.id("shops")),
  },
  handler: async (ctx, { waId, step, answers, status, turn, draftShopId }) => {
    const existing = await ctx.db
      .query("onboardingSessions")
      .withIndex("by_waId", (q) => q.eq("waId", waId))
      .unique();
    const now = Date.now();
    if (!existing) {
      return ctx.db.insert("onboardingSessions", {
        waId,
        step,
        answers,
        status,
        turn,
        draftShopId,
        updatedAt: now,
      });
    }
    await ctx.db.patch(existing._id, {
      step,
      answers,
      status,
      turn,
      updatedAt: now,
      draftShopId: draftShopId ?? undefined,
    });
    return existing._id;
  },
});

export const createDraftShop = internalMutation({
  args: {
    waId: v.string(),
    name: v.string(),
    kind,
    category,
    city: v.string(),
    neighborhood: v.string(),
    address: v.string(),
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    open: v.number(),
    close: v.number(),
    hours: v.optional(v.string()),
    blurb: v.string(),
    tags: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const existingChannel = await ctx.db
      .query("sellerChannels")
      .withIndex("by_waId", (q) => q.eq("waId", args.waId))
      .unique();
    if (existingChannel?.shopId) {
      const shop = await ctx.db.get(existingChannel.shopId);
      if (shop) return { shopId: shop._id, slug: shop.slug, reused: true };
    }

    const owned = await ctx.db
      .query("shops")
      .withIndex("by_owner", (q) => q.eq("ownerToken", `wa:${args.waId}`))
      .collect();
    if (owned.length >= MAX_DRAFT_SHOPS_PER_CHANNEL) {
      throw new Error("This WhatsApp number already has the maximum number of shops.");
    }

    const slug = await uniqueSlug(ctx, args.name);
    const point = cityPoint(args.city, `${args.waId}:${slug}`);
    const shopId = await ctx.db.insert("shops", {
      slug,
      name: args.name,
      kind: args.kind,
      category: args.category,
      city: args.city,
      neighborhood: args.neighborhood,
      address: args.address,
      lat: args.lat ?? point.lat,
      lng: args.lng ?? point.lng,
      rating: 0,
      reviews: 0,
      open: args.open,
      close: args.close,
      blurb: args.blurb,
      tags: args.tags,
      ownerToken: `wa:${args.waId}`,
      ownerKey: mintOwnerKey(),
      source: "whatsapp",
      hours: args.hours,
      claimCode: mintClaimCode(),
      status: "pending",
      submittedAt: Date.now(),
    });

    const channel = await ctx.db
      .query("sellerChannels")
      .withIndex("by_waId", (q) => q.eq("waId", args.waId))
      .unique();
    if (channel) await ctx.db.patch(channel._id, { shopId });
    else
      await ctx.db.insert("sellerChannels", {
        waId: args.waId,
        shopId,
        status: "active",
        consentAt: Date.now(),
        lastSeenAt: Date.now(),
      });

    const created = await ctx.db.get(shopId);
    return { shopId, slug, claimCode: created?.claimCode ?? null };
  },
});

export const upsertCatalog = internalMutation({
  args: {
    shopId: v.id("shops"),
    items: v.array(
      v.object({
        name: v.string(),
        price: v.number(),
        currency: v.optional(v.string()),
        unit: v.optional(v.string()),
        category: v.optional(v.string()),
        description: v.optional(v.string()),
        stock: v.optional(v.number()),
        imageId: v.optional(v.id("_storage")),
        tags: v.optional(v.array(v.string())),
        source: v.union(
          v.literal("voice"),
          v.literal("doc"),
          v.literal("video"),
          v.literal("photo"),
          v.literal("manual"),
        ),
      }),
    ),
  },
  handler: async (ctx, { shopId, items }) => {
    const existing = await ctx.db
      .query("catalogItems")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .collect();
    const byName = new Map(existing.map((item) => [item.name.toLowerCase(), item]));
    let created = 0;
    let updated = 0;
    const now = Date.now();

    for (const item of items) {
      const name = item.name.trim();
      if (!name || !Number.isFinite(item.price) || item.price < 0) continue;
      const match = byName.get(name.toLowerCase());
      const stock =
        item.stock === undefined ? undefined : Math.max(0, Math.round(item.stock));
      if (match) {
        await ctx.db.patch(match._id, {
          price: item.price,
          currency: item.currency ?? match.currency,
          unit: item.unit === "" ? undefined : (item.unit ?? match.unit),
          category: item.category?.trim().slice(0, 40) || match.category,
          description: item.description?.trim().slice(0, 240) || match.description,
          stock,
          available: stock === undefined || stock > 0,
          ...(item.imageId ? { imageId: item.imageId } : {}),
          tags: item.tags ?? match.tags,
          source: item.source,
          updatedAt: now,
          priceConfirmedAt: now,
        });
        updated += 1;
      } else {
        await ctx.db.insert("catalogItems", {
          shopId,
          name,
          price: item.price,
          currency: item.currency ?? "NGN",
          unit: item.unit,
          category: item.category?.trim().slice(0, 40) || undefined,
          description: item.description?.trim().slice(0, 240) || undefined,
          stock,
          imageId: item.imageId,
          tags: item.tags ?? [],
          available: stock === undefined || stock > 0,
          source: item.source,
          updatedAt: now,
          priceConfirmedAt: now,
        });
        created += 1;
      }
    }
    return { created, updated };
  },
});

export const setAvailability = internalMutation({
  args: { shopId: v.id("shops"), name: v.string(), available: v.boolean() },
  handler: async (ctx, { shopId, name, available }) => {
    const items = await ctx.db
      .query("catalogItems")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .collect();
    const match = items.find((item) => item.name.toLowerCase() === name.trim().toLowerCase());
    if (!match) return { found: false };
    await ctx.db.patch(match._id, { available, updatedAt: Date.now() });
    return { found: true };
  },
});

export const publishShop = internalMutation({
  args: { shopId: v.id("shops") },
  handler: async (ctx, { shopId }) => {
    const shop = await ctx.db.get(shopId);
    if (!shop) throw new Error("Shop not found");
    const session = await ctx.db
      .query("onboardingSessions")
      .withIndex("by_waId", (q) => q.eq("waId", shop.ownerToken.replace(/^wa:/, "")))
      .unique();
    if (session) {
      await ctx.db.patch(session._id, {
        status: "published",
        updatedAt: Date.now(),
      });
    }
    return { slug: shop.slug, name: shop.name };
  },
});

/** Dev helper: remove a WhatsApp-created shop and everything attached to it. */
export const purgeWaShop = internalMutation({
  args: { shopId: v.id("shops") },
  handler: async (ctx, { shopId }) => {
    const items = await ctx.db
      .query("catalogItems")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .collect();
    for (const item of items) await ctx.db.delete(item._id);

    const media = await ctx.db
      .query("mediaAssets")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .collect();
    for (const asset of media) await ctx.db.delete(asset._id);

    const channels = await ctx.db.query("sellerChannels").collect();
    for (const channel of channels) {
      if (channel.shopId !== shopId) continue;
      await ctx.db.patch(channel._id, { shopId: undefined });
      const session = await ctx.db
        .query("onboardingSessions")
        .withIndex("by_waId", (q) => q.eq("waId", channel.waId))
        .unique();
      if (session) await ctx.db.delete(session._id);
    }
    await ctx.db.delete(shopId);
    return { removedItems: items.length };
  },
});

/** Public read: catalog prices are public, same as deals. */
export const catalog = query({
  args: { shopId: v.id("shops") },
  handler: async (ctx, { shopId }) =>
    ctx.db
      .query("catalogItems")
      .withIndex("by_shop", (q) => q.eq("shopId", shopId))
      .collect(),
});
