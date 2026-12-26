import type { DealPage } from "@/lib/offers";

export type DealMeta = {
  title: string;
  description: string;
  image: string | null;
};

function convexUrl() {
  const env = import.meta.env as Record<string, string | undefined>;
  return (env.VITE_CONVEX_URL ?? process.env.VITE_CONVEX_URL ?? "").trim();
}

/**
 * The preview a seller's link makes in WhatsApp. Fetched over the public query
 * API during SSR, because a crawler never runs the client bundle.
 */
export async function dealMeta(id: string): Promise<DealMeta | null> {
  const url = convexUrl();
  if (!url) return null;
  try {
    const response = await fetch(`${url}/api/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: "deals:byId", args: { id }, format: "json" }),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { status?: string; value?: DealPage | null };
    const deal = body.status === "success" ? body.value : null;
    if (!deal) return null;

    const headline = deal.item ? `${deal.pct}% off ${deal.item.name}` : `${deal.pct}% off at ${deal.shop.name}`;
    const money = (value: number) => `₦${Math.round(value).toLocaleString("en-NG")}`;
    const price = deal.item
      ? `${money(deal.item.dealPrice)} (was ${money(deal.item.price)})`
      : deal.fromPrice !== null
        ? `from ${money(deal.fromPrice)}`
        : `${deal.pct}% off everything`;
    const hours = Math.max(0, Math.round((deal.endsAt - Date.now()) / 3_600_000));
    const ends = hours < 1 ? "ending soon" : hours < 24 ? `${hours}h left` : `${Math.round(hours / 24)}d left`;

    return {
      title: `${headline} · ${deal.shop.name}, ${deal.shop.neighborhood}`,
      description: `${price} · ${deal.title}${deal.detail ? ` — ${deal.detail}` : ""} · ${ends}. Live on Bazaar.`,
      image: deal.shop.coverUrl,
    };
  } catch {
    return null;
  }
}
