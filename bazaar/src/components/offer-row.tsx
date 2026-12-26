import { Link } from "@tanstack/react-router";
import { Clock3, MapPin, MessageCircle, Share2 } from "lucide-react";
import { formatCountdown } from "@/data/catalog";
import { useTrackOffer } from "@/lib/convex/hooks";
import { isOpen } from "@/lib/geo";
import { freshnessLabel } from "../../convex/lib/offers";
import { naira, waLink } from "@/lib/seller/format";
import { cn } from "@/lib/cn";
import { shareDeal } from "@/lib/share";
import type { FeedOffer } from "@/lib/offers";

/** One live offer, as a buyer sees it in the feed and as a seller shares it. */
export function OfferRow({ offer, now }: { offer: FeedOffer; now: number }) {
  const track = useTrackOffer();
  const link = waLink(offer.shop.phone ?? "");
  const freshness = offer.confirmedAt !== null ? freshnessLabel(offer.confirmedAt, now) : null;
  const open = isOpen({ open: offer.shop.open, close: offer.shop.close }, new Date(now));

  return (
    <li className="glass overflow-hidden rounded-2xl">
      <div className="flex gap-3 p-3">
        <Link
          to="/deals/$id"
          params={{ id: offer.id }}
          className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-surface-2"
        >
          {offer.shop.coverUrl ? (
            <img
              src={offer.shop.coverUrl}
              alt=""
              className="size-full object-cover"
              loading="lazy"
            />
          ) : (
            <span className="grid size-full place-items-center text-lg font-extrabold text-faint">
              {offer.shop.name.slice(0, 1)}
            </span>
          )}
          <span className="absolute left-1 top-1 rounded-md bg-linear-to-br from-pink to-orange px-1.5 py-0.5 text-[10px] font-extrabold text-white">
            −{offer.pct}%
          </span>
        </Link>

        <div className="min-w-0 flex-1">
          <Link to="/deals/$id" params={{ id: offer.id }} className="block">
            <p className="truncate text-sm font-semibold">{offer.title}</p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
              <MapPin className="size-3 shrink-0" />
              <span className="truncate">
                {offer.shop.name} · {offer.shop.neighborhood}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded px-1 text-[10px] font-semibold",
                  open ? "bg-green/15 text-green" : "bg-surface-2 text-faint",
                )}
              >
                {open ? "open" : "closed"}
              </span>
            </p>
          </Link>

          {offer.item ? (
            <p className="mt-1 flex flex-wrap items-baseline gap-1.5 text-sm">
              <span className="font-semibold tabular-nums">{naira(offer.item.dealPrice)}</span>
              <span className="text-xs text-faint tabular-nums line-through">
                {naira(offer.item.price)}
              </span>
              <span className="truncate text-xs text-muted">
                {offer.item.name}
                {offer.minQty > 1 ? ` · ${offer.minQty}+` : ""}
              </span>
            </p>
          ) : (
            <p className="mt-1 flex flex-wrap items-baseline gap-1.5 text-sm">
              {offer.fromPrice !== null ? (
                <>
                  <span className="font-semibold tabular-nums">from {naira(offer.fromPrice)}</span>
                  <span className="text-xs text-muted">whole shop · {offer.pct}% off</span>
                </>
              ) : (
                <span className="text-xs text-muted">Whole shop, {offer.pct}% off</span>
              )}
            </p>
          )}

          <p className="mt-1 flex items-center gap-2 truncate text-[11px] text-faint">
            <span className="inline-flex shrink-0 items-center gap-1 text-orange">
              <Clock3 className="size-3" /> {formatCountdown(offer.endsAt - now)}
            </span>
            {offer.remaining !== null ? <span className="shrink-0">{offer.remaining} left</span> : null}
            <span className="truncate">{freshness ?? "price not confirmed yet"}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-line px-3 py-2">
        {link ? (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            onClick={() =>
              void track({ kind: "chat", shopSlug: offer.shop.slug, dealId: offer.id, source: "feed" })
            }
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full bg-green/15 text-xs font-semibold text-green"
          >
            <MessageCircle className="size-3.5" /> WhatsApp
          </a>
        ) : null}
        <Link
          to="/shop/$id"
          params={{ id: offer.shop.slug }}
          className="inline-flex h-8 flex-1 items-center justify-center rounded-full border border-line text-xs font-semibold text-muted"
        >
          Shop
        </Link>
        <button
          type="button"
          onClick={() => void shareDeal(offer)}
          className="grid size-8 place-items-center rounded-full border border-line text-muted"
          aria-label={`Share ${offer.title}`}
        >
          <Share2 className="size-3.5" />
        </button>
      </div>
    </li>
  );
}
