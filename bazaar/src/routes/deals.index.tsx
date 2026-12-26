import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Flame } from "lucide-react";
import { Mark } from "@/components/brand";
import { OfferRow } from "@/components/offer-row";
import { categories, cities, cityById, type CategoryId, type CityId } from "@/data/catalog";
import { useDealFeed } from "@/lib/convex/hooks";
import { isOpen } from "@/lib/geo";
import { isFresh } from "../../convex/lib/offers";
import { cn } from "@/lib/cn";

export const Route = createFileRoute("/deals/")({
  head: () => ({
    meta: [
      { title: "Live deals near you · Bazaar" },
      {
        name: "description",
        content:
          "Every live discount on Bazaar, freshest prices first: what local shops are charging today in Lagos, Abuja and beyond.",
      },
    ],
  }),
  component: DealsFeed,
});

function DealsFeed() {
  const [city, setCity] = useState<CityId>("lagos");
  const [category, setCategory] = useState<CategoryId | null>(null);
  const [openOnly, setOpenOnly] = useState(false);
  const offers = useDealFeed({ city, ...(category ? { category } : {}) });
  const now = Date.now();

  const rows = useMemo(() => {
    const list = offers ?? [];
    return openOnly
      ? list.filter((offer) =>
          isOpen({ open: offer.shop.open, close: offer.shop.close }, new Date()),
        )
      : list;
  }, [offers, openOnly]);

  const fresh = rows.filter((offer) => isFresh(offer.confirmedAt, now)).length;

  return (
    <div className="min-h-dvh bg-bg pb-16 text-fg">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-2.5 px-4 py-3">
          <Link
            to="/"
            className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-muted"
            aria-label="Back to the map"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <Mark className="size-8 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-extrabold tracking-tight">Live deals</h1>
            <p className="truncate text-[11px] text-faint">
              {rows.length} on offer · {fresh} with a price checked this week
            </p>
          </div>
          <select
            aria-label="City"
            value={city}
            onChange={(event) => setCity(event.target.value as CityId)}
            className="glass h-9 shrink-0 rounded-full px-3 text-sm font-medium outline-none"
          >
            {cities.map((entry) => (
              <option key={entry.id} value={entry.id} className="bg-bg">
                {entry.name}
              </option>
            ))}
          </select>
        </div>
        <div className="no-scrollbar mx-auto flex max-w-5xl items-center gap-2 overflow-x-auto px-4 pb-3">
          <button
            type="button"
            onClick={() => setOpenOnly((value) => !value)}
            aria-pressed={openOnly}
            className={cn(
              "h-8 shrink-0 rounded-full border px-3 text-xs font-semibold",
              openOnly ? "border-transparent bg-fg text-bg" : "border-line text-muted",
            )}
          >
            Open now
          </button>
          {categories.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setCategory((value) => (value === entry.id ? null : entry.id))}
              aria-pressed={category === entry.id}
              className={cn(
                "h-8 shrink-0 rounded-full border px-3 text-xs font-semibold",
                category === entry.id
                  ? "border-transparent bg-fg text-bg"
                  : "border-line text-muted",
              )}
            >
              {entry.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-4">
        {offers === undefined ? (
          <p className="py-16 text-center text-sm text-muted">Loading offers…</p>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center">
            <Flame className="mx-auto size-6 text-faint" />
            <p className="mt-3 text-sm font-semibold">
              No live deals {openOnly ? "open now " : ""}in {cityById(city).name}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted">
              Deals last hours, not weeks — check back later, or{" "}
              <Link to="/" className="underline">
                browse the map
              </Link>
              .
            </p>
          </div>
        ) : (
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {rows.map((offer) => (
              <OfferRow key={offer.id} offer={offer} now={now} />
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
