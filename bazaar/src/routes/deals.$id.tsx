import { useEffect, useRef } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Clock3, MapPin, MessageCircle, Share2, Store } from "lucide-react";
import { Mark } from "@/components/brand";
import { formatCountdown } from "@/data/catalog";
import { useDeal, useTrackOffer } from "@/lib/convex/hooks";
import { useNow } from "@/lib/hooks";
import { isOpen } from "@/lib/geo";
import { freshnessLabel } from "../../convex/lib/offers";
import { naira, waLink } from "@/lib/seller/format";
import { cn } from "@/lib/cn";
import { shareDeal } from "@/lib/share";
import { createServerFn } from "@tanstack/react-start";

/** The crawler-facing meta, resolved on the server: a WhatsApp preview never runs JS. */
const loadDealMeta = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data }) => {
    const { dealMeta } = await import("@/lib/offers.server");
    return dealMeta(data);
  });

export const Route = createFileRoute("/deals/$id")({
  loader: async ({ params }) => ({ meta: await loadDealMeta({ data: params.id }) }),
  head: ({ loaderData }) => {
    const meta = loaderData?.meta;
    return {
      meta: [
        { title: meta ? meta.title : "Offer on Bazaar" },
        {
          name: "description",
          content: meta?.description ?? "Live local offers and prices on Bazaar.",
        },
        { property: "og:type", content: "website" },
        { property: "og:title", content: meta ? meta.title : "Offer on Bazaar" },
        {
          property: "og:description",
          content: meta?.description ?? "Live local offers and prices on Bazaar.",
        },
        ...(meta?.image ? [{ property: "og:image", content: meta.image }] : []),
      ],
    };
  },
  component: DealPage,
});

function DealPage() {
  const { id } = Route.useParams();
  const deal = useDeal(id);
  const now = useNow(30_000);
  const track = useTrackOffer();
  const seen = useRef(false);

  useEffect(() => {
    if (!deal || seen.current) return;
    seen.current = true;
    void track({ kind: "view", shopSlug: deal.shop.slug, dealId: deal.id, source: "deal" });
  }, [deal, track]);

  // `head` only sees loader data during SSR, so the tab title is set here as well.
  useEffect(() => {
    if (deal) document.title = `${deal.pct}% off ${deal.item?.name ?? deal.shop.name} · Bazaar`;
    return () => {
      document.title = "Bazaar";
    };
  }, [deal]);

  const link = waLink(deal?.shop.phone ?? "");
  const open = deal ? isOpen({ open: deal.shop.open, close: deal.shop.close }, new Date()) : false;

  return (
    <div className="min-h-dvh bg-bg pb-16 text-fg">
      <header className="mx-auto flex max-w-2xl items-center gap-2.5 px-4 py-3">
        <Link
          to="/"
          className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-muted"
          aria-label="Back to the map"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <Mark className="size-8 shrink-0 rounded-full" />
        <span className="text-sm font-semibold">Bazaar</span>
        <Link
          to="/deals"
          className="ml-auto text-xs font-semibold text-muted underline decoration-line"
        >
          All deals
        </Link>
      </header>

      <main className="mx-auto max-w-2xl px-4">
        {deal === undefined ? (
          <p className="py-20 text-center text-sm text-muted">Loading the offer…</p>
        ) : deal === null ? (
          <div className="py-20 text-center">
            <p className="text-sm font-semibold">This offer has ended or never existed</p>
            <Link to="/deals" className="mt-2 inline-block text-xs text-muted underline">
              See what is live right now
            </Link>
          </div>
        ) : (
          <article className="glass overflow-hidden rounded-3xl">
            <div
              className={cn(
                "relative h-44 w-full bg-surface-2",
                !deal.shop.coverUrl && "bg-linear-to-br from-pink to-orange",
              )}
            >
              {deal.shop.coverUrl ? (
                <img src={deal.shop.coverUrl} alt="" className="size-full object-cover" />
              ) : null}
              <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-extrabold text-white">
                −{deal.pct}%
              </span>
              {!deal.live ? (
                <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">
                  ended
                </span>
              ) : null}
            </div>

            <div className="space-y-3 p-4">
              <div>
                <h1 className="text-xl font-extrabold tracking-tight">{deal.title}</h1>
                {deal.detail ? <p className="mt-1 text-sm text-muted">{deal.detail}</p> : null}
              </div>

              {deal.item ? (
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-2xl font-extrabold tabular-nums">
                    {naira(deal.item.dealPrice)}
                  </span>
                  <span className="text-sm text-faint line-through tabular-nums">
                    {naira(deal.item.price)}
                  </span>
                  <span className="text-sm text-muted">
                    {deal.item.name}
                    {deal.item.unit ? ` · ${deal.item.unit}` : ""}
                  </span>
                </div>
              ) : deal.fromPrice !== null ? (
                <p className="flex flex-wrap items-baseline gap-2">
                  <span className="text-2xl font-extrabold tabular-nums">
                    from {naira(deal.fromPrice)}
                  </span>
                  <span className="text-sm text-muted">
                    {deal.pct}% off everything in the shop
                  </span>
                </p>
              ) : (
                <p className="text-2xl font-extrabold">{deal.pct}% off</p>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <Link
                  to="/shop/$id"
                  params={{ id: deal.shop.slug }}
                  className="inline-flex items-center gap-1 font-semibold text-fg underline decoration-line"
                >
                  <Store className="size-3.5" /> {deal.shop.name}
                </Link>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" />
                  {deal.shop.neighborhood}, {deal.shop.city}
                </span>
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                    open ? "bg-green/15 text-green" : "bg-surface-2 text-faint",
                  )}
                >
                  {open ? "open now" : "closed"}
                </span>
              </div>

              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint">
                <span className="inline-flex items-center gap-1 text-orange">
                  <Clock3 className="size-3.5" />
                  {now ? formatCountdown(deal.endsAt - now) : "—"}
                </span>
                {deal.remaining !== null ? <span>{deal.remaining} left</span> : null}
                {deal.minQty > 1 ? <span>{deal.minQty}+ for this price</span> : null}
                <span>{freshnessLabel(deal.confirmedAt, now ?? Date.now()) ?? "price not confirmed yet"}</span>
              </p>

              <p className="rounded-xl border border-line bg-surface/60 p-3 text-[11px] text-muted">
                Pay at the shop — Bazaar is the price layer, not the till. Confirm the price on
                WhatsApp before you travel.
              </p>

              <div className="flex items-center gap-2 pt-1">
                {link ? (
                  <a
                    href={link}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() =>
                      void track({
                        kind: "chat",
                        shopSlug: deal.shop.slug,
                        dealId: deal.id,
                        source: "deal",
                      })
                    }
                    className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-green/15 text-sm font-semibold text-green"
                  >
                    <MessageCircle className="size-4" /> Chat on WhatsApp
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={() => deal && void shareDeal(deal)}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold text-muted"
                >
                  <Share2 className="size-4" /> Share
                </button>
              </div>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
