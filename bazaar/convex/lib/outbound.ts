import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { dialCodeForCity, waIdFromContact } from "./phone.ts";

/**
 * Outbound delivery. A seller action never talks to WhatsApp itself: it writes a
 * row here, the agent service claims it through `/agent`, sends it on the shop's
 * channel and reports back. Every message is also logged in `waMessages`, so the
 * thread in the dashboard and the buyer's request page show the same text.
 */

export type OutboundKind = "reply" | "quote" | "notification";

const CURRENCY: Record<string, string> = {
  lagos: "₦",
  abuja: "₦",
  "port harcourt": "₦",
  accra: "GH₵",
  nairobi: "KSh ",
  london: "£",
};

/** Money in the shop's own currency, without depending on Intl in the isolate. */
export function moneyFor(city: string, amount: number) {
  const symbol = CURRENCY[city.trim().toLowerCase()] ?? "₦";
  const whole = Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${symbol}${whole}`;
}

export function quoteBody(input: {
  shopName: string;
  itemName: string;
  qty: number;
  amount: number;
  city: string;
  note?: string;
}) {
  const total = moneyFor(input.city, input.amount * input.qty);
  const lines = [
    `${input.shopName}: your quote for ${input.qty} × ${input.itemName} is ${total}.`,
  ];
  if (input.note?.trim()) lines.push(input.note.trim());
  lines.push("Accept it in Bazaar → Bookings, or reply here with a question.");
  return lines.join("\n");
}

export function replyBody(shopName: string, reply: string) {
  return `${shopName}: ${reply.trim()}`;
}

export function statusBody(input: {
  shopName: string;
  itemName: string;
  qty: number;
  status: "confirmed" | "declined" | "completed";
  city: string;
  amount?: number | null;
  reason?: string;
}) {
  const item = `${input.qty} × ${input.itemName}`;
  if (input.status === "confirmed") {
    const price = input.amount ? ` at ${moneyFor(input.city, input.amount * input.qty)}` : "";
    return `${input.shopName}: ${item} is confirmed${price}. Pay at the shop and bring this chat.`;
  }
  if (input.status === "completed") {
    return `${input.shopName}: ${item} is marked picked up. Thanks — a review in Bazaar → Bookings helps the next buyer.`;
  }
  const reason = input.reason?.trim();
  return `${input.shopName}: ${item} is not available right now.${reason ? ` ${reason}` : ""}`;
}

/** Queue a message for the agent's channel. Null when there is no usable number. */
export async function enqueueOutbound(
  ctx: MutationCtx,
  input: {
    shop: Doc<"shops">;
    booking?: Doc<"bookings"> | null;
    kind: OutboundKind;
    body: string;
  },
) {
  const toWaId = waIdFromContact(input.booking?.contact, dialCodeForCity(input.shop.city));
  if (!toWaId) return null;

  return await ctx.db.insert("outboundMessages", {
    shopId: input.shop._id,
    bookingId: input.booking?._id,
    toWaId,
    kind: input.kind,
    body: input.body.slice(0, 1000),
    status: "queued",
    attempts: 0,
    createdAt: Date.now(),
  });
}

/** Claim a batch for sending, newest last. Rows half-sent by a dead agent are retried. */
export async function claimOutbound(ctx: MutationCtx, limit: number) {
  const now = Date.now();
  const queued = await ctx.db
    .query("outboundMessages")
    .withIndex("by_status", (q) => q.eq("status", "queued"))
    .collect();

  const claimable = queued
    .filter((row) => row.attempts < 3 && (row.claimedAt ?? 0) < now - 90_000)
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(0, Math.max(1, Math.min(limit, 50)));

  const batch: {
    id: Id<"outboundMessages">;
    shopId: Id<"shops">;
    shopName: string;
    from: string | null;
    to: string;
    kind: OutboundKind;
    body: string;
    attempts: number;
  }[] = [];

  for (const row of claimable) {
    await ctx.db.patch(row._id, { attempts: row.attempts + 1, claimedAt: now });
    const shop = await ctx.db.get(row.shopId);
    const channel = shop
      ? await ctx.db
          .query("sellerChannels")
          .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
          .first()
      : null;
    batch.push({
      id: row._id,
      shopId: row.shopId,
      shopName: shop?.name ?? "Shop",
      from: channel?.waId ?? null,
      to: row.toWaId,
      kind: row.kind,
      body: row.body,
      attempts: row.attempts + 1,
    });
  }
  return batch;
}

/** The channel carried it: stamp the row, then log it as an outbound WhatsApp message. */
export async function markOutboundSent(
  ctx: MutationCtx,
  input: { id: Id<"outboundMessages">; provider: string },
) {
  const row = await ctx.db.get(input.id);
  if (!row) return false;
  const now = Date.now();
  await ctx.db.patch(row._id, {
    status: "sent",
    provider: input.provider,
    sentAt: now,
    lastError: undefined,
  });
  await ctx.db.insert("waMessages", {
    waMessageId: `out-${row._id}`,
    waId: row.toWaId,
    direction: "out",
    type: "text",
    body: row.body,
    createdAt: now,
    bookingId: row.bookingId,
    outboundId: row._id,
  });
  return true;
}

/** Give up after three tries; before that the row goes back to the queue. */
export async function markOutboundFailed(
  ctx: MutationCtx,
  input: { id: Id<"outboundMessages">; error: string },
) {
  const row = await ctx.db.get(input.id);
  if (!row) return false;
  const error = input.error.slice(0, 300);
  const giveUp = row.attempts >= 3;
  await ctx.db.patch(row._id, {
    status: giveUp ? "failed" : "queued",
    lastError: error,
    claimedAt: giveUp ? row.claimedAt : undefined,
  });
  return true;
}
