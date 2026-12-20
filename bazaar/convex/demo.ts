import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { recomputeShopRating } from "./reviews";

/**
 * Demo activity for one shop: two weeks of customers, requests and deals so the
 * seller area has something real to chart. Run with
 * `npx convex run demo:seedActivity '{"slug":"adeola-fabrics"}'`.
 */

/** [name, phone, how many requests, how many days ago they first asked] */
const plan: [string, string, number, number][] = [
  ["Ngozi Okafor", "0803 214 5567", 6, 6],
  ["Tunde Bakare", "0812 449 8821", 5, 13],
  ["Amaka Eze", "0705 118 2204", 4, 11],
  ["Segun Adeyemi", "0806 733 9012", 3, 9],
  ["Fatima Bello", "0814 602 7745", 3, 2],
  ["Chidi Nwosu", "0802 998 4410", 2, 13],
  ["Yewande Ojo", "0708 552 3318", 2, 7],
  ["Musa Ibrahim", "0809 145 6672", 1, 1],
  ["Blessing Etim", "0703 887 1290", 1, 3],
  ["Kelechi Obi", "0815 220 5563", 1, 12],
];

const notes = [
  "Coming Saturday morning",
  "Do you have it in navy?",
  "Need enough for a wedding",
  "Can I pay on delivery?",
  "",
  "",
  "Please keep two for me",
  "",
];

const replies = [
  "Yes, plenty in stock — come before noon.",
  "I have navy, holding it for you.",
  "That size is fine, I will cut it now.",
  "Cash or transfer at pickup, no problem.",
];

const quantities = [2, 1, 3, 1, 4, 2, 1, 5, 2, 1, 3, 2];

export const seedActivity = internalMutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!shop) throw new Error(`Unknown shop: ${slug}`);

    const catalog = await ctx.db
      .query("catalogItems")
      .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
      .collect();
    if (catalog.length === 0) throw new Error("Add a catalog first — the demo asks for real items");

    const marker = `demo-${slug}`;
    const existing = await ctx.db
      .query("bookings")
      .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
      .collect();
    if (existing.some((booking) => booking.deviceId.startsWith(marker))) return 0;

    const now = Date.now();
    const day = 86_400_000;
    let index = 0;
    let created = 0;

    let customer = 0;
    for (const [name, phone, count, firstDaysAgo] of plan) {
      customer += 1;
      for (let turn = 0; turn < count; turn += 1) {
        // Stagger the first request of each customer so no single day spikes.
        const spread =
          0.3 +
          (customer % 4) * 0.9 +
          (count === 1 ? 0 : (firstDaysAgo * turn) / (count - 1));
        const at =
          now - Math.round(spread * day) - ((index * 7) % 20) * 3_600_000 - customer * 23 * 60_000;
        const item = catalog[index % catalog.length];
        const age = (now - at) / day;
        const status = age < 1.2 ? "pending" : index % 9 === 0 ? "declined" : "confirmed";
        const replied = status === "confirmed" && index % 3 === 0;

        await ctx.db.insert("bookings", {
          shopId: shop._id,
          itemName: item.name,
          qty: quantities[index % quantities.length],
          kind: index % 6 === 4 ? "quote" : "reserve",
          deviceId: `${marker}-${index}`,
          at,
          status,
          customerName: name,
          contact: phone,
          note: notes[index % notes.length] || undefined,
          reply: replied ? replies[index % replies.length] : undefined,
          repliedAt: replied ? at + 40 * 60_000 : undefined,
        });
        index += 1;
        created += 1;
      }
    }

    for (let deal = 0; deal < 3; deal += 1) {
      const startsAt = now - (deal + 1) * 2 * day;
      await ctx.db.insert("deals", {
        shopId: shop._id,
        title: ["Weekend fabric bundle", "Lace by the roll", "Aso-oke clearance"][deal],
        detail: "Seeded example of a finished deal",
        pct: [15, 25, 30][deal],
        startsAt,
        endsAt: startsAt + 6 * 3_600_000,
        source: "seed",
        active: false,
      });
      created += 1;
    }

    return created;
  },
});

const reviewers = [
  "Ngozi Okafor",
  "Tunde Bakare",
  "Amaka Eze",
  "Segun Adeyemi",
  "Fatima Bello",
  "Chidi Nwosu",
  "Yewande Ojo",
  "Musa Ibrahim",
  "Blessing Etim",
  "Kelechi Obi",
  "Halima Sani",
  "Emeka Obi",
];

const reviewLines = [
  "Good quality and the price was fair. Will come back.",
  "They had exactly what I asked for and held it for me.",
  "Friendly, quick to answer on WhatsApp. Pickup was easy.",
  "Stock was as described. Slight wait but worth it.",
  "Fair price, no haggling games. Recommended.",
  "Ordered twice now, same quality both times.",
  "",
];

/**
 * Gives seeded shops review rows whose average matches the rating the catalog
 * advertises, so the map, the shop page and the dashboard agree with the rows.
 * Shops with no rating stay at zero and read "New on Bazaar".
 */
export const seedReviews = internalMutation({
  args: { slug: v.optional(v.string()), perShop: v.optional(v.number()) },
  handler: async (ctx, { slug, perShop }) => {
    const shops = slug
      ? await ctx.db
          .query("shops")
          .withIndex("by_slug", (q) => q.eq("slug", slug))
          .collect()
      : await ctx.db.query("shops").collect();

    const now = Date.now();
    const day = 86_400_000;
    const count = Math.max(3, Math.min(20, perShop ?? 12));
    let created = 0;

    for (const shop of shops) {
      if (!slug && shop.rating <= 0) continue;

      const existing = await ctx.db
        .query("reviews")
        .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
        .collect();
      if (existing.length) continue;

      const target = shop.rating > 0 ? shop.rating : 4.5;
      const wobble = [-0.4, 0.3, 0, 0.5, -0.2, 0.1, -0.6];

      for (let index = 0; index < count; index += 1) {
        const rating = Math.max(1, Math.min(5, Math.round(target + wobble[index % wobble.length])));
        const at = now - (index + 1) * 3 * day - index * 5 * 3_600_000;

        const bookingId = await ctx.db.insert("bookings", {
          shopId: shop._id,
          itemName: "repeat order",
          qty: 1,
          kind: "reserve",
          deviceId: `demo-rev-${shop.slug}-${index}`,
          at,
          status: "completed",
          customerName: reviewers[index % reviewers.length],
          confirmedAt: at + 3_600_000,
          completedAt: at + 2 * day,
        });

        await ctx.db.insert("reviews", {
          shopId: shop._id,
          bookingId,
          deviceId: `demo-rev-${shop.slug}-${index}`,
          authorName: reviewers[index % reviewers.length],
          rating,
          text: reviewLines[index % reviewLines.length] || undefined,
          createdAt: at + 2 * day,
          status: "published",
        });
        created += 1;
      }

      await recomputeShopRating(ctx, shop._id);
    }

    return created;
  },
});

/** Removes seeded demo rows so the seed can be run again. */
export const resetActivity = internalMutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!shop) throw new Error(`Unknown shop: ${slug}`);
    const marker = `demo-${slug}`;
    const bookings = await ctx.db
      .query("bookings")
      .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
      .collect();
    const deals = await ctx.db
      .query("deals")
      .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
      .collect();
    let removed = 0;
    for (const booking of bookings) {
      if (!booking.deviceId.startsWith(marker)) continue;
      await ctx.db.delete(booking._id);
      removed += 1;
    }
    for (const deal of deals) {
      if (deal.source !== "seed") continue;
      await ctx.db.delete(deal._id);
      removed += 1;
    }
    return removed;
  },
});

/** Fresh dashboard claim code for a demo shop, so a new account can link it. */
/**
 * The dev auth database is in-memory, so a dev-server restart leaves shops
 * pointing at a user id that no longer exists. Clearing the owner (and the code
 * that was already used) lets the shop be claimed again with a fresh code.
 * Internal: callable only with the deploy key, never from a browser.
 */
export const detachShop = internalMutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!shop) throw new Error(`Unknown shop: ${slug}`);
    await ctx.db.patch(shop._id, { ownerId: undefined, claimCode: undefined });
    return true;
  },
});

/**
 * Give the demo shop's items a category, a stock count and a one-line blurb so
 * the buyer page shows real groups instead of one flat list.
 */
export const seedCatalogDetail = internalMutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!shop) throw new Error(`Unknown shop: ${slug}`);
    const items = await ctx.db
      .query("catalogItems")
      .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
      .collect();

    const detail: Record<string, { category: string; stock: number; description: string }> = {
      ankara: { category: "Fabrics", stock: 18, description: "Wax print, 6 yards per piece" },
      lace: { category: "Fabrics", stock: 4, description: "French lace, sold by the yard" },
      "aso oke": { category: "Fabrics", stock: 6, description: "Handwoven, comes in sets" },
      "head tie": { category: "Accessories", stock: 12, description: "Matching gele, any colour" },
    };

    let updated = 0;
    for (const [index, item] of items.entries()) {
      const match = detail[item.name.toLowerCase()];
      await ctx.db.patch(item._id, {
        category: match?.category,
        stock: match?.stock ?? 10,
        description: match?.description ?? item.description,
        sortOrder: index,
        available: true,
        updatedAt: Date.now(),
      });
      updated += 1;
    }
    return updated;
  },
});

export const mintClaimCode = internalMutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!shop) throw new Error(`Unknown shop: ${slug}`);
    const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    const code = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
    await ctx.db.patch(shop._id, { claimCode: code });
    return code;
  },
});
