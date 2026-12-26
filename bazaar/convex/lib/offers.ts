/**
 * Ordering and freshness rules for the offers feed.
 *
 * Kept free of Convex types so the ranking a buyer sees can be unit tested: a
 * stale price is the one failure mode that kills trust in a price layer, so the
 * rule that demotes stale offers is worth more than the query that feeds it.
 */

export const DAY_MS = 86_400_000;

/** A price older than this counts as unconfirmed and loses its place in the feed. */
export const FRESH_DAYS = 7;

export type OfferRank = {
  pct: number;
  endsAt: number;
  /** When the price behind the offer was last confirmed; null when never. */
  confirmedAt: number | null;
  rating: number;
};

export function isFresh(confirmedAt: number | null, now: number) {
  if (confirmedAt === null) return false;
  const age = now - confirmedAt;
  return age <= FRESH_DAYS * DAY_MS;
}

/**
 * Fresh offers first, then the deepest discount, then whichever ends soonest —
 * urgency is the reason a buyer opens the feed twice in a week.
 */
export function rankOffers<T extends OfferRank>(offers: readonly T[], now: number): T[] {
  return [...offers].sort((a, b) => {
    const fresh = Number(isFresh(b.confirmedAt, now)) - Number(isFresh(a.confirmedAt, now));
    if (fresh !== 0) return fresh;
    if (b.pct !== a.pct) return b.pct - a.pct;
    if (a.endsAt !== b.endsAt) return a.endsAt - b.endsAt;
    return b.rating - a.rating;
  });
}

/** "price confirmed today" / "2 days ago"; null when there is nothing to say. */
export function freshnessLabel(confirmedAt: number | null, now: number): string | null {
  if (confirmedAt === null) return null;
  const days = Math.floor((now - confirmedAt) / DAY_MS);
  if (days <= 0) return "price checked today";
  if (days === 1) return "price checked yesterday";
  if (days < 30) return `price checked ${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? "price checked a month ago" : `price checked ${months} months ago`;
}
