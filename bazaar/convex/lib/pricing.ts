/**
 * What a deal does to a price. Kept free of Convex imports so the shop page, the
 * request sheet and the booking mutation all run the same arithmetic — the price
 * a buyer reads must be the price the server records.
 */

export type PricingDeal = {
  pct: number;
  startsAt: number;
  endsAt: number;
  active: boolean;
  scope?: "shop" | "items" | null;
  itemIds?: readonly string[] | null;
  minQty?: number | null;
  redemptionLimit?: number | null;
  redeemed?: number | null;
};

export type DealTarget = {
  /** Catalog item id, or null when the item is not in the catalog (seed items). */
  itemId?: string | null;
  qty: number;
};

/** True while the deal is inside its window and has redemptions left. */
export function dealLive(deal: PricingDeal, now: number) {
  if (!deal.active) return false;
  if (deal.startsAt > now || deal.endsAt <= now) return false;
  const limit = deal.redemptionLimit ?? null;
  if (limit !== null && (deal.redeemed ?? 0) >= limit) return false;
  return true;
}

export function dealCoversItem(deal: PricingDeal, itemId?: string | null) {
  if ((deal.scope ?? "shop") === "shop") return true;
  if (!itemId) return false;
  return (deal.itemIds ?? []).includes(itemId);
}

export function dealApplies(deal: PricingDeal, target: DealTarget, now: number) {
  if (!dealLive(deal, now)) return false;
  if (!dealCoversItem(deal, target.itemId)) return false;
  return target.qty >= (deal.minQty ?? 1);
}

/** The biggest discount the buyer qualifies for; ties go to the older deal. */
export function bestDealFor<T extends PricingDeal>(
  deals: readonly T[],
  target: DealTarget,
  now: number,
): T | null {
  let best: T | null = null;
  for (const deal of deals) {
    if (!dealApplies(deal, target, now)) continue;
    if (!best || deal.pct > best.pct) best = deal;
  }
  return best;
}

/** Naira-style rounding: whole units, never free, never above the list price. */
export function dealPrice(listPrice: number, pct: number) {
  const cut = Math.round(listPrice * (1 - pct / 100));
  return Math.max(1, Math.min(Math.round(listPrice), cut));
}

export function priceFor<T extends PricingDeal>(
  listPrice: number,
  deals: readonly T[],
  target: DealTarget,
  now: number,
) {
  const deal = bestDealFor(deals, target, now);
  return { deal, price: deal ? dealPrice(listPrice, deal.pct) : Math.round(listPrice) };
}

/** How many redemptions are left when the deal is capped, otherwise null. */
export function redemptionsLeft(deal: PricingDeal) {
  const limit = deal.redemptionLimit ?? null;
  if (limit === null) return null;
  return Math.max(0, limit - (deal.redeemed ?? 0));
}
