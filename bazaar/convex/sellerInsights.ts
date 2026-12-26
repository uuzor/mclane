import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";

/**
 * Read-only analytics for the seller area. Everything is derived from records
 * the seller already owns (bookings, deals, catalog) — no counters to drift and
 * nothing invented.
 */

const DAY = 86_400_000;
const SERIES_DAYS = 14;
const FEED_LIMIT = 40;

type FeedEvent = {
  id: string;
  kind: "request" | "reply" | "deal" | "deal_ended" | "catalog" | "shop" | "review";
  title: string;
  body: string;
  at: number;
  shopId: Id<"shops">;
  shopName: string;
  href: string;
};

type SellerOverview = {
  generatedAt: number;
  totals: {
    shops: number;
    items: number;
    soldOut: number;
    liveDeals: number;
    requests: number;
    pending: number;
    confirmed: number;
    declined: number;
    customers: number;
    newCustomers: number;
    repeatCustomers: number;
    requestsLast7: number;
    confirmedValue: number;
    pendingValue: number;
    completed: number;
    completedValue: number;
    rating: number;
    reviewCount: number;
    quotes: number;
    reserves: number;
  };
  series: { day: string; requests: number; confirmed: number; value: number }[];
  topItems: { name: string; requests: number; qty: number; value: number }[];
  attention: { id: string; label: string; detail: string; href: string; tone: string }[];
  feed: FeedEvent[];
  unread: number;
  seenAt: number | null;
};

type ShopRow = {
  shop: Doc<"shops">;
  bookings: Doc<"bookings">[];
  deals: Doc<"deals">[];
  catalog: Doc<"catalogItems">[];
  reviews: Doc<"reviews">[];
};

async function requireOwner(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Sign in to manage your shop");
  return identity.subject;
}

async function optionalOwner(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  return identity?.subject ?? null;
}

/** Shape the dashboard renders before a session resolves. */
function emptyOverview(): SellerOverview {
  return {
    generatedAt: Date.now(),
    totals: {
      shops: 0,
      items: 0,
      soldOut: 0,
      liveDeals: 0,
      requests: 0,
      pending: 0,
      confirmed: 0,
      declined: 0,
      customers: 0,
      newCustomers: 0,
      repeatCustomers: 0,
      requestsLast7: 0,
      confirmedValue: 0,
      pendingValue: 0,
      completed: 0,
      completedValue: 0,
      rating: 0,
      reviewCount: 0,
      quotes: 0,
      reserves: 0,
    },
    series: [],
    topItems: [],
    attention: [],
    feed: [],
    unread: 0,
    seenAt: null,
  };
}

async function ownerRows(ctx: QueryCtx, ownerId: string): Promise<ShopRow[]> {
  const shops = await ctx.db
    .query("shops")
    .withIndex("by_ownerId", (q) => q.eq("ownerId", ownerId))
    .collect();

  return await Promise.all(
    shops.map(async (shop) => {
      const [bookings, deals, catalog, reviews] = await Promise.all([
        ctx.db
          .query("bookings")
          .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
          .order("desc")
          .collect(),
        ctx.db
          .query("deals")
          .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
          .collect(),
        ctx.db
          .query("catalogItems")
          .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
          .collect(),
        ctx.db
          .query("reviews")
          .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
          .collect(),
      ]);
      return { shop, bookings, deals, catalog, reviews };
    }),
  );
}

function dayKey(at: number) {
  return new Date(at).toISOString().slice(0, 10);
}

function priceBook(rows: ShopRow[]) {
  const book = new Map<string, number>();
  for (const row of rows) {
    for (const item of row.catalog) {
      book.set(`${row.shop._id}|${item.name.toLowerCase()}`, item.price);
    }
  }
  return book;
}

function bookingValue(book: Map<string, number>, booking: Doc<"bookings">) {
  const price = book.get(`${booking.shopId}|${booking.itemName.toLowerCase()}`) ?? 0;
  return price * Math.max(1, booking.qty);
}

/** Phone digits when we have them, the browser id otherwise, so a customer stays one row. */
function customerKey(booking: Doc<"bookings">) {
  const digits = (booking.contact ?? "").replace(/\D/g, "");
  if (digits.length >= 7) return `tel:${digits}`;
  if (booking.customerName) return `name:${booking.customerName.trim().toLowerCase()}`;
  return `device:${booking.deviceId}`;
}

function buildFeed(rows: ShopRow[], now: number): FeedEvent[] {
  const events: FeedEvent[] = [];

  for (const { shop, bookings, deals, catalog, reviews } of rows) {
    const approved = (shop.status ?? "pending") === "approved";
    events.push({
      id: `shop-${shop._id}`,
      kind: "shop",
      title: approved ? `${shop.name} is on the map` : `${shop.name} is in review`,
      body: approved
        ? shop.source === "whatsapp"
          ? "Registered over WhatsApp"
          : "Added from the dashboard"
        : shop.status === "rejected"
          ? shop.rejectionReason || "Rejected by a reviewer"
          : shop.source === "whatsapp"
            ? "Registered over WhatsApp — waiting on a reviewer"
            : "Added from the dashboard — waiting on a reviewer",
      at: shop._creationTime,
      shopId: shop._id,
      shopName: shop.name,
      href: "/seller/settings",
    });

    for (const booking of bookings.slice(0, 20)) {
      const who = booking.customerName || booking.contact || "A customer";
      events.push({
        id: `req-${booking._id}`,
        kind: "request",
        title:
          booking.kind === "quote"
            ? `${who} asked for a quote`
            : `${who} reserved ${booking.qty} × ${booking.itemName}`,
        body: booking.note ? `“${booking.note}”` : booking.contact ? booking.contact : "",
        at: booking.at,
        shopId: shop._id,
        shopName: shop.name,
        href: "/seller/requests",
      });
      if (booking.repliedAt) {
        events.push({
          id: `reply-${booking._id}`,
          kind: "reply",
          title: `You replied to ${who}`,
          body: booking.reply ? `“${booking.reply.slice(0, 120)}”` : "",
          at: booking.repliedAt,
          shopId: shop._id,
          shopName: shop.name,
          href: "/seller/requests",
        });
      }
    }

    for (const review of reviews) {
      if (review.status !== "published") continue;
      events.push({
        id: `review-${review._id}`,
        kind: "review",
        title: `${review.authorName} rated ${shop.name} ${review.rating}★`,
        body: review.text ? `“${review.text.slice(0, 120)}”` : "",
        at: review.createdAt,
        shopId: shop._id,
        shopName: shop.name,
        href: "/seller/reviews",
      });
    }

    for (const deal of deals) {
      events.push({
        id: `deal-${deal._id}`,
        kind: "deal",
        title: `Deal live: ${deal.pct}% off ${deal.title}`,
        body: shop.name,
        at: deal.startsAt,
        shopId: shop._id,
        shopName: shop.name,
        href: "/seller/deals",
      });
      const ended = !deal.active || deal.endsAt < now;
      if (ended && deal.endsAt > now - SERIES_DAYS * DAY) {
        events.push({
          id: `deal-end-${deal._id}`,
          kind: "deal_ended",
          title: `Deal ended: ${deal.title}`,
          body: shop.name,
          at: Math.min(deal.endsAt, now),
          shopId: shop._id,
          shopName: shop.name,
          href: "/seller/deals",
        });
      }
    }

    const recentCatalog = catalog
      .filter((item) => item.updatedAt > now - 7 * DAY)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 3);
    for (const item of recentCatalog) {
      events.push({
        id: `item-${item._id}-${item.updatedAt}`,
        kind: "catalog",
        title: `${item.name} ${item.available ? "updated" : "marked sold out"}`,
        body: `₦${item.price.toLocaleString("en-NG")}${item.unit ? ` · ${item.unit}` : ""} · ${shop.name}`,
        at: item.updatedAt,
        shopId: shop._id,
        shopName: shop.name,
        href: "/seller/catalog",
      });
    }
  }

  return events.sort((a, b) => b.at - a.at).slice(0, FEED_LIMIT);
}

/** KPIs, a 14-day request series, top items, an activity feed and unread count. */
export const overview = query({
  args: {},
  handler: async (ctx) => {
    const ownerId = await optionalOwner(ctx);
    if (!ownerId) return emptyOverview();
    const now = Date.now();
    const rows = await ownerRows(ctx, ownerId);
    const book = priceBook(rows);
    const seen = await ctx.db
      .query("sellerSeen")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", ownerId))
      .first();

    const all = rows.flatMap((row) => row.bookings.map((booking) => ({ booking, shop: row.shop })));
    const pending = all.filter(({ booking }) => (booking.status ?? "pending") === "pending");
    const confirmed = all.filter(({ booking }) => booking.status === "confirmed");
    const declined = all.filter(({ booking }) => booking.status === "declined");
    const completed = all.filter(({ booking }) => booking.status === "completed");
    const publishedReviews = rows.flatMap((row) =>
      row.reviews.filter((review) => review.status === "published"),
    );
    const rating = publishedReviews.length
      ? Math.round(
          (publishedReviews.reduce((sum, review) => sum + review.rating, 0) /
            publishedReviews.length) *
            10,
        ) / 10
      : 0;

    const customers = new Map<string, { firstAt: number; lastAt: number; count: number }>();
    for (const { booking } of all) {
      const key = customerKey(booking);
      const entry = customers.get(key);
      if (!entry) customers.set(key, { firstAt: booking.at, lastAt: booking.at, count: 1 });
      else {
        entry.count += 1;
        entry.firstAt = Math.min(entry.firstAt, booking.at);
        entry.lastAt = Math.max(entry.lastAt, booking.at);
      }
    }

    const series = Array.from({ length: SERIES_DAYS }, (_, index) => {
      const at = now - (SERIES_DAYS - 1 - index) * DAY;
      return { day: dayKey(at), requests: 0, confirmed: 0, value: 0 };
    });
    const byDay = new Map(series.map((entry) => [entry.day, entry]));
    for (const { booking } of all) {
      const bucket = byDay.get(dayKey(booking.at));
      if (!bucket) continue;
      bucket.requests += 1;
      if (booking.status === "confirmed") bucket.confirmed += 1;
      if (booking.status === "confirmed") bucket.value += bookingValue(book, booking);
    }

    const topItems = new Map<string, { name: string; requests: number; qty: number; value: number }>();
    for (const { booking } of all) {
      const entry = topItems.get(booking.itemName) ?? {
        name: booking.itemName,
        requests: 0,
        qty: 0,
        value: 0,
      };
      entry.requests += 1;
      entry.qty += Math.max(1, booking.qty);
      entry.value += bookingValue(book, booking);
      topItems.set(booking.itemName, entry);
    }

    const feed = buildFeed(rows, now);
    const seenAt = seen?.seenAt ?? 0;

    const items = rows.flatMap((row) => row.catalog);
    const liveDeals = rows.flatMap((row) =>
      row.deals.filter((deal) => deal.active && deal.endsAt > now),
    );
    const dealsEndingSoon = liveDeals.filter((deal) => deal.endsAt - now < 2 * 60 * 60 * 1000);
    const missingPhoto = rows.filter((row) => !row.shop.photoId).length;
    const itemsWithoutPhoto = items.filter((item) => !item.imageId).length;

    const attention: { id: string; label: string; detail: string; href: string; tone: string }[] = [];
    if (pending.length) {
      attention.push({
        id: "pending",
        label: `${pending.length} request${pending.length === 1 ? "" : "s"} waiting`,
        detail: "Confirm or reply so the customer knows you saw it.",
        href: "/seller/requests",
        tone: "brand",
      });
    }
    if (dealsEndingSoon.length) {
      attention.push({
        id: "deals",
        label: `${dealsEndingSoon.length} deal${dealsEndingSoon.length === 1 ? "" : "s"} ending within 2 hours`,
        detail: "Republish if the stock is still there.",
        href: "/seller/deals",
        tone: "orange",
      });
    }
    const soldOut = items.filter((item) => !item.available);
    if (soldOut.length) {
      attention.push({
        id: "soldout",
        label: `${soldOut.length} item${soldOut.length === 1 ? "" : "s"} sold out`,
        detail: "Restock or remove so buyers do not ask for what you cannot sell.",
        href: "/seller/catalog",
        tone: "orange",
      });
    }
    if (!publishedReviews.length) {
      attention.push({
        id: "reviews",
        label: "No reviews yet",
        detail: "Reviews only come from confirmed bookings. Mark pickups complete to earn them.",
        href: "/seller/reviews",
        tone: "teal",
      });
    }
    if (itemsWithoutPhoto) {
      attention.push({
        id: "item-photo",
        label: `${itemsWithoutPhoto} item${itemsWithoutPhoto === 1 ? "" : "s"} have no photo`,
        detail: "Items with a photo get reserved more often. Add one from the catalog page.",
        href: "/seller/catalog",
        tone: "teal",
      });
    }
    if (missingPhoto) {
      attention.push({
        id: "photo",
        label: missingPhoto === 1 ? "One shop has no photo" : `${missingPhoto} shops have no photo`,
        detail: "Shops with a photo get picked from the map far more often.",
        href: "/seller/settings",
        tone: "teal",
      });
    }

    return {
      generatedAt: now,
      totals: {
        shops: rows.length,
        items: items.length,
        soldOut: soldOut.length,
        liveDeals: liveDeals.length,
        requests: all.length,
        pending: pending.length,
        confirmed: confirmed.length,
        declined: declined.length,
        customers: customers.size,
        newCustomers: Array.from(customers.values()).filter((entry) => entry.firstAt > now - 7 * DAY)
          .length,
        repeatCustomers: Array.from(customers.values()).filter((entry) => entry.count > 1).length,
        requestsLast7: all.filter(({ booking }) => booking.at > now - 7 * DAY).length,
        confirmedValue: confirmed.reduce((sum, { booking }) => sum + bookingValue(book, booking), 0),
        pendingValue: pending.reduce((sum, { booking }) => sum + bookingValue(book, booking), 0),
        completed: completed.length,
        completedValue: completed.reduce((sum, { booking }) => sum + bookingValue(book, booking), 0),
        rating,
        reviewCount: publishedReviews.length,
        quotes: all.filter(({ booking }) => booking.kind === "quote").length,
        reserves: all.filter(({ booking }) => booking.kind === "reserve").length,
      },
      series,
      topItems: Array.from(topItems.values())
        .sort((a, b) => b.requests - a.requests)
        .slice(0, 5),
      attention,
      feed,
      unread: feed.filter((event) => event.at > seenAt).length,
      seenAt: seen?.seenAt ?? null,
    };
  },
});

/** Everyone who has asked this seller for something, newest first. */
export const customers = query({
  args: {},
  handler: async (ctx) => {
    const ownerId = await optionalOwner(ctx);
    if (!ownerId) return [];
    const rows = await ownerRows(ctx, ownerId);
    const book = priceBook(rows);

    const groups = new Map<
      string,
      {
        id: string;
        name: string;
        contact: string;
        requests: number;
        pending: number;
        confirmed: number;
        declined: number;
        qty: number;
        value: number;
        firstAt: number;
        lastAt: number;
        shops: { id: Id<"shops">; name: string }[];
        history: {
          id: Id<"bookings">;
          itemName: string;
          qty: number;
          kind: "reserve" | "quote";
          status: string;
          note: string;
          at: number;
          shopName: string;
        }[];
      }
    >();

    for (const { shop, bookings } of rows) {
      for (const booking of bookings) {
        const key = customerKey(booking);
        const entry =
          groups.get(key) ??
          {
            id: key,
            name: "",
            contact: "",
            requests: 0,
            pending: 0,
            confirmed: 0,
            declined: 0,
            qty: 0,
            value: 0,
            firstAt: booking.at,
            lastAt: booking.at,
            shops: [],
            history: [],
          };
        entry.requests += 1;
        entry.qty += Math.max(1, booking.qty);
        entry.value += bookingValue(book, booking);
        const status = booking.status ?? "pending";
        if (status === "pending") entry.pending += 1;
        if (status === "confirmed") entry.confirmed += 1;
        if (status === "declined") entry.declined += 1;
        entry.firstAt = Math.min(entry.firstAt, booking.at);
        entry.lastAt = Math.max(entry.lastAt, booking.at);
        if (booking.customerName && !entry.name) entry.name = booking.customerName;
        if (booking.contact && !entry.contact) entry.contact = booking.contact;
        if (!entry.shops.some((row) => row.id === shop._id)) {
          entry.shops.push({ id: shop._id, name: shop.name });
        }
        entry.history.push({
          id: booking._id,
          itemName: booking.itemName,
          qty: booking.qty,
          kind: booking.kind,
          status,
          note: booking.note ?? "",
          at: booking.at,
          shopName: shop.name,
        });
        groups.set(key, entry);
      }
    }

    return Array.from(groups.values())
      .map((entry) => ({
        ...entry,
        history: entry.history.sort((a, b) => b.at - a.at).slice(0, 12),
        name: entry.name || (entry.contact ? "Customer" : "Walk-in customer"),
      }))
      .sort((a, b) => b.lastAt - a.lastAt);
  },
});

/** Clears the notification badge for this seller. */
export const markSeen = mutation({
  args: {},
  handler: async (ctx) => {
    const ownerId = await requireOwner(ctx);
    const existing = await ctx.db
      .query("sellerSeen")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", ownerId))
      .first();
    const now = Date.now();
    if (existing) await ctx.db.patch(existing._id, { seenAt: now });
    else await ctx.db.insert("sellerSeen", { ownerId, seenAt: now });
    return now;
  },
});
