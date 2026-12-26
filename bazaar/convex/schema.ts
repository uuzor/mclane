import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const kind = v.union(
  v.literal("shop"),
  v.literal("reseller"),
  v.literal("supplier"),
  v.literal("distributor"),
);

export const category = v.union(
  v.literal("food"),
  v.literal("grocery"),
  v.literal("bakery"),
  v.literal("fashion"),
  v.literal("beauty"),
  v.literal("home"),
  v.literal("electronics"),
);

/**
 * Moderation state of a shop. `pending` is the default for anything a seller or
 * the WhatsApp agent creates, so a shop is invisible publicly until a human
 * approves it. Rows written before moderation existed have no `status`; they are
 * treated as `pending` until `moderation.backfillApproved` runs.
 */
export const shopStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("rejected"),
  v.literal("suspended"),
);

export const dealSource = v.union(
  v.literal("seed"),
  v.literal("app"),
  v.literal("webhook"),
  v.literal("agent"),
);

export default defineSchema({
  shops: defineTable({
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
    phone: v.optional(v.string()),
    photoId: v.optional(v.id("_storage")),
    ownerToken: v.string(),
    /** Better Auth user id of the seller who owns this shop. */
    ownerId: v.optional(v.string()),
    /** Capability minted when a shop is claimed; only ever returned to its owner. */
    ownerKey: v.optional(v.string()),
    /** Where the shop came from: the web dashboard or the WhatsApp agent. */
    source: v.optional(v.union(v.literal("web"), v.literal("whatsapp"))),
    /** Human-readable trading hours, e.g. "Mon–Sat 8am–7pm". */
    hours: v.optional(v.string()),
    /** Short code a WhatsApp seller types on the web dashboard to link this shop. */
    claimCode: v.optional(v.string()),
    /** Moderation state; absent on rows written before moderation existed. */
    status: v.optional(shopStatus),
    submittedAt: v.optional(v.number()),
    reviewedAt: v.optional(v.number()),
    /** Admin email that approved or rejected the shop. */
    reviewedBy: v.optional(v.string()),
    rejectionReason: v.optional(v.string()),
  })
    .index("by_status", ["status"])
    .index("by_slug", ["slug"])
    .index("by_city", ["city"])
    .index("by_owner", ["ownerToken"])
    .index("by_ownerId", ["ownerId"])
    .index("by_claimCode", ["claimCode"])
    .searchIndex("search_name", {
      searchField: "name",
      filterFields: ["city", "category"],
    }),

  /** One row per moderation decision, so a rejected shop can explain itself later. */
  moderationEvents: defineTable({
    shopId: v.id("shops"),
    action: v.union(
      v.literal("submit"),
      v.literal("approve"),
      v.literal("reject"),
      v.literal("suspend"),
    ),
    byEmail: v.string(),
    at: v.number(),
    reason: v.optional(v.string()),
  })
    .index("by_shop", ["shopId"])
    .index("by_at", ["at"]),

  deals: defineTable({
    shopId: v.id("shops"),
    title: v.string(),
    detail: v.string(),
    pct: v.number(),
    startsAt: v.number(),
    endsAt: v.number(),
    source: dealSource,
    active: v.boolean(),
    /** "shop" (the default) covers everything; "items" only the ids listed. */
    scope: v.optional(v.union(v.literal("shop"), v.literal("items"))),
    itemIds: v.optional(v.array(v.id("catalogItems"))),
    /** Quantity that unlocks the discount; 1 when absent. */
    minQty: v.optional(v.number()),
    /** Total redemptions allowed before the deal closes itself; unlimited when absent. */
    redemptionLimit: v.optional(v.number()),
    redeemed: v.optional(v.number()),
  })
    .index("by_shop", ["shopId"])
    .index("by_active", ["active"])
    .index("by_active_endsAt", ["active", "endsAt"]),

  bookings: defineTable({
    shopId: v.id("shops"),
    itemName: v.string(),
    qty: v.number(),
    kind: v.union(v.literal("reserve"), v.literal("quote")),
    deviceId: v.string(),
    at: v.number(),
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("confirmed"),
        v.literal("declined"),
        v.literal("completed"),
        v.literal("cancelled"),
        v.literal("expired"),
      ),
    ),
    contact: v.optional(v.string()),
    /** Name the customer gave when they asked, so the seller knows who they are. */
    customerName: v.optional(v.string()),
    note: v.optional(v.string()),
    reply: v.optional(v.string()),
    repliedAt: v.optional(v.number()),
    /** Price the seller quoted, in naira; locked once the buyer accepts. */
    quoteAmount: v.optional(v.number()),
    quoteNote: v.optional(v.string()),
    quoteAt: v.optional(v.number()),
    declineReason: v.optional(v.string()),
    confirmedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    cancelledAt: v.optional(v.number()),
    /** Better Auth user id once the buyer signs in; merged with deviceId in reads. */
    buyerId: v.optional(v.string()),
    /** Catalog price when the request was made, before any deal. */
    listPrice: v.optional(v.number()),
    /** Unit price actually offered, with the deal applied. Locked at request time. */
    unitPrice: v.optional(v.number()),
    /** The deal that produced `unitPrice`, so confirming can count the redemption. */
    dealId: v.optional(v.id("deals")),
    dealPct: v.optional(v.number()),
  })
    .index("by_device", ["deviceId"])
    .index("by_buyer", ["buyerId"])
    .index("by_shop", ["shopId"])
    .index("by_shop_status", ["shopId", "status"]),

  /** A review may only be written against a confirmed or completed booking. */
  reviews: defineTable({
    shopId: v.id("shops"),
    bookingId: v.id("bookings"),
    deviceId: v.string(),
    buyerId: v.optional(v.string()),
    authorName: v.string(),
    rating: v.number(),
    text: v.optional(v.string()),
    createdAt: v.number(),
    status: v.union(v.literal("published"), v.literal("hidden")),
  })
    .index("by_shop", ["shopId"])
    .index("by_shop_status", ["shopId", "status"])
    .index("by_booking", ["bookingId"])
    .index("by_device", ["deviceId"])
    .index("by_buyer", ["buyerId"]),

  saves: defineTable({
    shopId: v.id("shops"),
    deviceId: v.string(),
  })
    .index("by_device", ["deviceId"])
    .index("by_device_shop", ["deviceId", "shopId"]),

  /** A WhatsApp number that talks to the seller agent. */
  /** When a seller last opened their notifications; drives the unread count. */
  sellerSeen: defineTable({
    ownerId: v.string(),
    seenAt: v.number(),
  }).index("by_ownerId", ["ownerId"]),

  sellerChannels: defineTable({
    waId: v.string(),
    phone: v.optional(v.string()),
    displayName: v.optional(v.string()),
    shopId: v.optional(v.id("shops")),
    status: v.union(v.literal("active"), v.literal("blocked")),
    consentAt: v.optional(v.number()),
    lastSeenAt: v.number(),
  })
    .index("by_waId", ["waId"])
    .index("by_shop", ["shopId"]),

  /** One registration interview per WhatsApp number. */
  onboardingSessions: defineTable({
    waId: v.string(),
    step: v.string(),
    answers: v.any(),
    draftShopId: v.optional(v.id("shops")),
    status: v.union(
      v.literal("active"),
      v.literal("draft_ready"),
      v.literal("published"),
      v.literal("abandoned"),
    ),
    turn: v.number(),
    updatedAt: v.number(),
  }).index("by_waId", ["waId"]),

  /** Inbound/outbound log; `waMessageId` is the idempotency key. */
  waMessages: defineTable({
    waMessageId: v.string(),
    waId: v.string(),
    direction: v.union(v.literal("in"), v.literal("out")),
    type: v.string(),
    body: v.optional(v.string()),
    createdAt: v.number(),
    /** Set when the message came from an `outboundMessages` row. */
    bookingId: v.optional(v.id("bookings")),
    outboundId: v.optional(v.id("outboundMessages")),
  })
    .index("by_waMessageId", ["waMessageId"])
    .index("by_waId", ["waId"]),

  /**
   * Seller replies, quotes and status notices waiting to leave through the
   * agent's WhatsApp channel. The agent claims a row, sends it, then reports
   * back; nothing else talks to Meta.
   */
  outboundMessages: defineTable({
    shopId: v.id("shops"),
    bookingId: v.optional(v.id("bookings")),
    toWaId: v.string(),
    kind: v.union(v.literal("reply"), v.literal("quote"), v.literal("notification")),
    body: v.string(),
    status: v.union(v.literal("queued"), v.literal("sent"), v.literal("failed")),
    /** graph | composio | console — whichever channel carried it. */
    provider: v.optional(v.string()),
    attempts: v.number(),
    lastError: v.optional(v.string()),
    /** Last time an agent picked the row up, so two agents do not double-send. */
    claimedAt: v.optional(v.number()),
    createdAt: v.number(),
    sentAt: v.optional(v.number()),
  })
    .index("by_status", ["status"])
    .index("by_shop", ["shopId"])
    .index("by_booking", ["bookingId"]),

  /** Photos, videos, voice notes and documents sent by a seller. */
  mediaAssets: defineTable({
    waId: v.string(),
    shopId: v.optional(v.id("shops")),
    kind: v.union(
      v.literal("photo"),
      v.literal("video"),
      v.literal("voice"),
      v.literal("document"),
    ),
    storageId: v.optional(v.id("_storage")),
    mime: v.optional(v.string()),
    bytes: v.optional(v.number()),
    analysis: v.optional(v.any()),
    createdAt: v.number(),
  })
    .index("by_waId", ["waId"])
    .index("by_shop", ["shopId"]),

  /** Priced items a seller sells; "cart" in the WhatsApp brief. */
  catalogItems: defineTable({
    shopId: v.id("shops"),
    name: v.string(),
    price: v.number(),
    currency: v.string(),
    unit: v.optional(v.string()),
    category: v.optional(v.string()),
    description: v.optional(v.string()),
    /** Undefined means untracked: no count to run down, no sold-out gate. */
    stock: v.optional(v.number()),
    imageId: v.optional(v.id("_storage")),
    sortOrder: v.optional(v.number()),
    tags: v.array(v.string()),
    available: v.boolean(),
    source: v.union(
      v.literal("voice"),
      v.literal("doc"),
      v.literal("video"),
      v.literal("photo"),
      v.literal("manual"),
    ),
    updatedAt: v.number(),
    /** Last time the price was confirmed by the seller or the agent; absent on older rows. */
    priceConfirmedAt: v.optional(v.number()),
  })
    .index("by_shop", ["shopId"])
    .index("by_shop_name", ["shopId", "name"]),

  /**
   * Buyer interest in an offer: a view when a deal renders, a chat when the
   * WhatsApp button is tapped. Sellers are sold on the second number.
   */
  offerEvents: defineTable({
    kind: v.union(v.literal("view"), v.literal("chat")),
    shopId: v.id("shops"),
    dealId: v.optional(v.id("deals")),
    /** Where the tap happened: `feed`, `deal`, `shop`, `map`. */
    source: v.optional(v.string()),
    deviceId: v.optional(v.string()),
    at: v.number(),
  })
    .index("by_deal_at", ["dealId", "at"])
    .index("by_shop_at", ["shopId", "at"]),
});
