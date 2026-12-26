import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Bookmark, Clock3, MapPin, Navigation, Package, Star, X } from "lucide-react";
import {
  activeDeals,
  categoryById,
  dealEndsAt,
  formatCountdown,
  formatMoney,
  itemsFor,
  kindById,
  type Shop,
} from "@/data/catalog";
import { formatDistance, formatHours, isOpen } from "@/lib/geo";
import { useShopCatalog, useShopDeals } from "@/lib/convex/hooks";
import { dealNote, priceItem, type LiveDeal } from "@/lib/deals";
import { cn } from "@/lib/cn";
import { iconFor } from "./map-icons";

/**
 * The map's second column on large screens: the same detail the shop page shows,
 * slim enough to sit beside the list with the map still visible on the right.
 */
export function ShopPanel({
  shop,
  distanceKm,
  now,
  saved,
  onToggleSave,
  onClose,
  onDirections,
}: {
  shop: Shop;
  distanceKm?: number;
  now: number | null;
  saved: boolean;
  onToggleSave: () => void;
  onClose: () => void;
  onDirections: () => void;
}) {
  const cat = categoryById(shop.category);
  const kind = kindById(shop.kind);
  const Icon = iconFor(shop);
  const open = now ? isOpen(shop.hours, new Date(now)) : null;
  const deals = now ? activeDeals(shop, now).sort((a, b) => b.pct - a.pct) : [];
  const top = deals[0];
  const catalog = useShopCatalog(shop.id);
  const shopDeals = useShopDeals(shop.id) ?? [];
  const live = (catalog?.items ?? []).filter((item) => item.available);
  // Same rule as the shop page: live rows when the shop has them, the seed catalog otherwise.
  const items =
    live.length > 0
      ? live.slice(0, 4).map((item) => ({
          id: item.id,
          name: item.name,
          price: item.price,
          unit: item.unit,
          imageUrl: item.imageUrl,
          stock: item.stock,
        }))
      : itemsFor(shop)
          .slice(0, 4)
          .map((item) => ({
            id: item.id,
            name: item.name,
            price: item.price,
            unit: null,
            imageUrl: null,
            stock: item.stock,
          }));
  const total = live.length || itemsFor(shop).length;

  return (
    <section
      aria-label={`${shop.name} details`}
      className="glass absolute left-[432px] top-[132px] z-20 hidden max-h-[calc(100dvh-148px)] w-[404px] flex-col overflow-hidden rounded-[28px] shadow-lift lg:flex"
    >
      <div className="relative h-40 shrink-0">
        <img
          src={shop.photoUrl || shop.coverUrl || cat.image}
          alt=""
          className="size-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/20 to-transparent" />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white"
            style={{ background: kind.color }}
          >
            <Icon className="size-3.5" strokeWidth={2.4} />
            {kind.label.replace(/s$/, "")}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="glass grid size-9 place-items-center rounded-full"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
        <div className="-mt-8 relative">
          <h2 className="text-[22px] font-extrabold leading-tight tracking-tight">{shop.name}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
            {shop.reviews > 0 ? (
              <span className="inline-flex items-center gap-1">
                <Star className="size-3.5 fill-orange text-orange" />
                {shop.rating.toFixed(1)} ({shop.reviews})
              </span>
            ) : (
              <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold text-teal">
                New on Bazaar
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" />
              {shop.neighborhood}
              {distanceKm !== undefined ? ` · ${formatDistance(distanceKm)}` : ""}
            </span>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
            {open !== null && (
              <span
                className={cn("inline-flex items-center gap-1", open ? "text-green" : "text-faint")}
              >
                <Clock3 className="size-3.5" />
                {open ? "Open" : "Closed"} · {formatHours(shop.hours.open, shop.hours.close)}
              </span>
            )}
            <span className="rounded-full border border-line-strong px-2 py-0.5 text-[11px] font-medium text-muted">
              {cat.label}
            </span>
          </p>
        </div>

        {top && now && (
          <div className="grad-border mt-3 flex items-center gap-3 rounded-[18px] p-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-pink to-orange text-sm font-extrabold">
              -{top.pct}%
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{top.title}</p>
              <p className="text-xs text-orange tabular-nums">
                {formatCountdown(dealEndsAt(top) - now)}
              </p>
            </div>
          </div>
        )}

        <p className="mt-3 text-[13px] leading-snug text-muted">{shop.blurb}</p>
        <p className="mt-1.5 text-[12px] text-faint">{shop.address}</p>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onDirections}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-fg text-[13px] font-bold text-bg"
          >
            <Navigation className="size-3.5 fill-bg" />
            Directions
          </button>
          <button
            type="button"
            onClick={onToggleSave}
            aria-pressed={saved}
            aria-label={saved ? `Unsave ${shop.name}` : `Save ${shop.name}`}
            className={cn(
              "grid size-10 place-items-center rounded-full border",
              saved ? "border-brand text-brand" : "border-line text-muted",
            )}
          >
            <Bookmark className={cn("size-4", saved && "fill-brand")} />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-wide text-faint">
            {total > 0 ? `${total} in the catalog` : "Catalog"}
          </p>
          <Link
            to="/shop/$id"
            params={{ id: shop.id }}
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand"
          >
            Open full page
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>

        {items.length === 0 ? (
          <p className="mt-2 rounded-[16px] border border-line px-3 py-6 text-center text-[13px] text-muted">
            Nothing listed yet. Ask about what you need.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {items.map((item) => {
              return (
                <li
                  key={item.id}
                  className="flex items-center gap-2.5 rounded-[16px] border border-line bg-surface p-2"
                >
                  <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-2 text-faint">
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt="" className="size-full object-cover" />
                    ) : (
                      <Package className="size-4" />
                    )}
                  </div>
                  <ShopPanelItem
                    name={item.name}
                    price={item.price}
                    unit={item.unit}
                    stock={item.stock}
                    city={shop.city}
                    itemId={catalog?.items.some((row) => row.id === item.id) ? item.id : null}
                    deals={shopDeals}
                    now={now}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

/** One catalog row in the panel, priced with whatever deal applies right now. */
function ShopPanelItem({
  name,
  price,
  unit,
  stock,
  city,
  itemId,
  deals,
  now,
}: {
  name: string;
  price: number;
  unit: string | null;
  stock: number | null;
  city: Shop["city"];
  itemId: string | null;
  deals: LiveDeal[];
  now: number | null;
}) {
  const priced = now ? priceItem(price, deals, itemId, 1, now) : null;
  const note = priced ? dealNote(priced) : null;
  return (
    <>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold">{name}</p>
        <p className="text-[11px] text-muted">
          {note ?? (stock !== null && stock > 0 ? `${stock} left` : "Ask for today’s price")}
        </p>
      </div>
      <p className="shrink-0 text-right text-[13px] font-bold tabular-nums">
        <span className={cn(priced?.was && "text-orange")}>
          {formatMoney(city, priced?.price ?? price)}
        </span>
        {priced?.was ? (
          <span className="ml-1 text-[10px] font-normal text-faint line-through">
            {formatMoney(city, priced.was)}
          </span>
        ) : null}
        {unit ? <span className="text-[10px] font-normal text-muted">/{unit}</span> : null}
      </p>
    </>
  );
}
