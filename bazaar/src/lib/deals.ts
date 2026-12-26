import { dealApplies, priceFor, redemptionsLeft } from "../../convex/lib/pricing";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";

/**
 * Buyer-side view of the deals a shop is running. The arithmetic is imported from
 * `convex/lib/pricing`, the same module the booking mutation uses, so an item tile
 * can never promise a price the server will not record.
 */

export type LiveDeal = FunctionReturnType<typeof api.deals.live>[number];

export type Priced = {
  /** Price to show big. */
  price: number;
  /** Pre-deal price, shown struck through; null when no deal applies. */
  was: number | null;
  pct: number | null;
  /** "2+ for 15% off" when the deal needs a quantity. */
  minQty: number | null;
  remaining: number | null;
};

export function priceItem(
  listPrice: number,
  deals: readonly LiveDeal[] | undefined,
  itemId: string | null,
  qty: number,
  now: number,
): Priced {
  const pool = deals ?? [];
  const { deal, price } = priceFor(listPrice, pool, { itemId, qty }, now);
  if (!deal) {
    // The item is not discounted at this quantity — say when it would be.
    const waiting = pool
      .filter((entry) => (entry.minQty ?? 1) > qty && dealApplies(entry, { itemId, qty: entry.minQty ?? 1 }, now))
      .map((entry) => entry.minQty ?? 1)
      .sort((a, b) => a - b)[0];
    return {
      price: Math.round(listPrice),
      was: null,
      pct: null,
      minQty: waiting ?? null,
      remaining: null,
    };
  }
  return {
    price,
    was: Math.round(listPrice),
    pct: deal.pct,
    minQty: (deal.minQty ?? 1) > 1 ? (deal.minQty ?? 1) : null,
    remaining: redemptionsLeft(deal),
  };
}

/** A short line for the tile: the deal, or what unlocks it. */
export function dealNote(priced: Priced): string | null {
  if (priced.pct !== null) {
    const parts = [`−${priced.pct}%`];
    if (priced.minQty) parts.push(`on ${priced.minQty}+`);
    if (priced.remaining !== null) parts.push(`${priced.remaining} left`);
    return parts.join(" · ");
  }
  if (priced.minQty) return `${priced.minQty}+ for a deal`;
  return null;
}
