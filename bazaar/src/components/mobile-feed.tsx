import { useEffect, useRef, useState } from "react";
import { ArrowRight, Clock3, Search, Star } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Mark } from "@/components/brand";
import { AccountChip } from "@/components/account-chip";
import { ShopCard } from "@/components/shop-card";
import {
  activeDeals,
  bestDeal,
  categoryById,
  cities,
  dealEndsAt,
  formatCountdown,
  type City,
  type CityId,
  type Deal,
  type Shop,
} from "@/data/catalog";
import { distanceKm } from "@/lib/geo";
import { cn } from "@/lib/cn";

export type FeedView = "explore" | "deals" | "saved";

const TITLES: Record<FeedView, string> = { explore: "Explore", deals: "Deals", saved: "Saved" };

export function MobileFeed({
  view,
  shops,
  savedShops,
  city,
  now,
  point,
  savedIds,
  query,
  onQuery,
  onCity,
  onOpen,
  onToggleSave,
}: {
  view: FeedView;
  shops: Shop[];
  savedShops: Shop[];
  city: City;
  now: number | null;
  point: { lat: number; lng: number };
  savedIds: string[];
  query: string;
  onQuery: (value: string) => void;
  onCity: (id: CityId) => void;
  onOpen: (id: string) => void;
  onToggleSave: (id: string) => void;
}) {
  const deals = now
    ? shops
        .flatMap((shop) => activeDeals(shop, now).map((deal) => ({ shop, deal })))
        .sort((a, b) => b.deal.pct - a.deal.pct)
    : [];
  const heroShops = [...shops]
    .sort(
      (a, b) =>
        (bestDeal(b, now ?? 0)?.pct ?? 0) - (bestDeal(a, now ?? 0)?.pct ?? 0) ||
        b.rating - a.rating,
    )
    .slice(0, 5);

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-bg lg:hidden">
      <header className="shrink-0 px-4 pb-2 pt-[max(12px,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <Mark className="size-9 shrink-0 rounded-full" />
          <h1 className="min-w-0 truncate text-xl font-extrabold tracking-tight">{TITLES[view]}</h1>
          <select
            aria-label="City"
            value={city.id}
            onChange={(e) => onCity(e.target.value as CityId)}
            className="glass ml-auto h-9 shrink-0 rounded-full px-3 text-sm font-medium outline-none"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id} className="bg-bg">
                {c.name}
              </option>
            ))}
          </select>
          <AccountChip className="[&>div>*:not(:first-child)]:hidden" />
        </div>
        <label className="glass mt-2 flex h-10 items-center rounded-full">
          <Search className="pointer-events-none ml-3.5 size-4 text-muted" />
          <input
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder={
              view === "deals"
                ? "Search deals"
                : view === "saved"
                  ? "Search saved"
                  : "Search shops, streets, tags"
            }
            className="h-full w-full rounded-full bg-transparent px-2.5 text-sm outline-none placeholder:text-faint"
          />
        </label>
      </header>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(96px+env(safe-area-inset-bottom))]">
        {view === "explore" && (
          <>
            {heroShops.length > 0 && <HeroCarousel shops={heroShops} now={now} onOpen={onOpen} />}
            <div className="mb-2 mt-5 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-muted">Near you in {city.name}</h2>
              <span className="text-xs text-faint">{shops.length} places</span>
            </div>
            <div className="flex flex-col gap-2">
              {shops.map((shop) => (
                <ShopCard
                  key={shop.id}
                  shop={shop}
                  distanceKm={distanceKm(point, shop)}
                  now={now}
                  saved={savedIds.includes(shop.id)}
                  onOpen={() => onOpen(shop.id)}
                  onToggleSave={() => onToggleSave(shop.id)}
                />
              ))}
              {shops.length === 0 && (
                <Empty text="Nothing matches. Clear a filter or switch city." />
              )}
            </div>
          </>
        )}

        {view === "deals" && (
          <>
            <div className="flex items-center justify-between py-2">
              <h2 className="text-sm font-semibold text-muted">
                {deals.length} live {deals.length === 1 ? "deal" : "deals"} in {city.name}
              </h2>
              <Link to="/deals" className="text-xs font-semibold text-orange underline">
                All offers
              </Link>
            </div>
            <div className="flex flex-col gap-2">
              {deals.map(({ shop, deal }) => (
                <DealRow
                  key={`${shop.id}-${deal.id}`}
                  shop={shop}
                  deal={deal}
                  now={now ?? 0}
                  onOpen={() => onOpen(shop.id)}
                />
              ))}
              {deals.length === 0 && (
                <Empty text="No live deals right now. Check the map for shops nearby." />
              )}
            </div>
          </>
        )}

        {view === "saved" && (
          <>
            <div className="flex items-center justify-between py-2">
              <h2 className="text-sm font-semibold text-muted">{savedShops.length} saved</h2>
              <span className="text-xs text-faint">On this device</span>
            </div>
            <div className="flex flex-col gap-2">
              {savedShops.map((shop) => (
                <ShopCard
                  key={shop.id}
                  shop={shop}
                  distanceKm={distanceKm(point, shop)}
                  now={now}
                  saved
                  onOpen={() => onOpen(shop.id)}
                  onToggleSave={() => onToggleSave(shop.id)}
                />
              ))}
              {savedShops.length === 0 && (
                <Empty text="Tap the bookmark on any shop to keep it here." />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function HeroCarousel({
  shops,
  now,
  onOpen,
}: {
  shops: Shop[];
  now: number | null;
  onOpen: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (shops.length < 2) return;
    const timer = setInterval(() => {
      const el = ref.current;
      if (!el) return;
      const next = (index + 1) % shops.length;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
      setIndex(next);
    }, 4200);
    return () => clearInterval(timer);
  }, [index, shops.length]);

  return (
    <div className="mt-3">
      <div
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget;
          const next = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          if (next !== index && next < shops.length) setIndex(next);
        }}
        className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto"
      >
        {shops.map((shop) => {
          const cat = categoryById(shop.category);
          const deal = now ? bestDeal(shop, now) : undefined;
          return (
            <button
              key={shop.id}
              type="button"
              onClick={() => onOpen(shop.id)}
              className="relative h-[200px] w-full shrink-0 snap-center overflow-hidden rounded-[24px] text-left"
            >
              <img src={cat.image} alt="" className="absolute inset-0 size-full object-cover" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/5" />
              {deal && now && (
                <span className="absolute left-3 top-3 rounded-full bg-gradient-to-r from-pink to-orange px-2.5 py-1 text-[11px] font-bold text-white">
                  -{deal.pct}% · {formatCountdown(dealEndsAt(deal) - now)}
                </span>
              )}
              <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur">
                <Star className="size-3 fill-orange text-orange" />
                {shop.rating.toFixed(1)}
              </span>
              <div className="absolute inset-x-4 bottom-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/60">
                  {cat.label}
                </p>
                <h2 className="mt-0.5 truncate text-xl font-extrabold text-white">{shop.name}</h2>
                <p className="mt-0.5 line-clamp-1 text-xs text-white/70">{shop.blurb}</p>
              </div>
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-center gap-1.5">
        {shops.map((shop, i) => (
          <span
            key={shop.id}
            className={cn(
              "h-1.5 rounded-full transition-all",
              i === index ? "w-5 bg-fg" : "w-1.5 bg-line-strong",
            )}
          />
        ))}
      </div>
    </div>
  );
}

function DealRow({
  shop,
  deal,
  now,
  onOpen,
}: {
  shop: Shop;
  deal: Deal;
  now: number;
  onOpen: () => void;
}) {
  const cat = categoryById(shop.category);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-[20px] border border-line bg-surface p-3 text-left transition-colors hover:border-line-strong"
    >
      <img src={cat.image} alt="" className="size-14 shrink-0 rounded-2xl object-cover" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="truncate text-[15px] font-semibold">{shop.name}</h3>
          <span className="shrink-0 rounded-full bg-gradient-to-r from-pink to-orange px-2 py-0.5 text-xs font-bold text-white">
            -{deal.pct}%
          </span>
        </div>
        <p className="truncate text-[13px] text-muted">{deal.title}</p>
        <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-orange">
          <Clock3 className="size-3" />
          {formatCountdown(dealEndsAt(deal) - now)}
        </p>
      </div>
      <ArrowRight className="size-4 shrink-0 text-faint" />
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-[20px] border border-line px-4 py-12 text-center text-sm text-muted">
      {text}
    </p>
  );
}
