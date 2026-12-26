import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Bookmark,
  CalendarCheck,
  Clock3,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  Package,
  Plus,
  Search,
  Star,
  X,
} from "lucide-react";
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
import { distanceKm, formatDistance, formatHours, isOpen } from "@/lib/geo";
import { useNow, useStartDirections } from "@/lib/hooks";
import { rehydrateStores, useAllShops, useBookings, useNav, useSaved } from "@/lib/stores";
import { cn } from "@/lib/cn";
import { useShopBySlug, useShopCatalog, useShopDeals, useTrackOffer } from "@/lib/convex/hooks";
import { dealNote, priceItem, type LiveDeal } from "@/lib/deals";
import { useShopReviews } from "@/lib/convex";
import { relativeTime } from "@/lib/seller/format";
import { iconFor } from "@/components/map-icons";

export const Route = createFileRoute("/shop/$id")({ component: ShopPage });

type Tab = "catalog" | "deals" | "about";

type LiveItem = {
  id: string;
  name: string;
  price: number;
  unit: string | null;
  category: string | null;
  description: string | null;
  stock: number | null;
  available: boolean;
  imageUrl: string | null;
  /** When the price was last confirmed; absent on catalogues written before freshness. */
  priceConfirmedAt?: number;
};

function ShopPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const now = useNow(1000);
  const shops = useAllShops();
  // A shop still in review is absent from the public feed, so the owner's preview
  // comes from `shops.bySlug`, which returns it only to the account that owns it.
  const preview = useShopBySlug(id);
  const shop = shops.find((s) => s.id === id) ?? preview ?? undefined;
  const inReview = preview?.status ? preview.status !== "approved" : false;
  const origin = useNav((s) => s.origin);
  const saved = useSaved((s) => s.ids.includes(id));
  const toggleSaved = useSaved((s) => s.toggle);
  const addBooking = useBookings((s) => s.add);
  const directions = useStartDirections();
  const [tab, setTab] = useState<Tab>("catalog");
  const liveItems: LiveItem[] = useShopCatalog(id)?.items ?? [];
  const liveDeals = useShopDeals(id) ?? [];
  const trackOffer = useTrackOffer();
  const trackChat = () =>
    trackOffer({ kind: "chat", shopSlug: id, ...(liveDeals[0] ? { dealId: liveDeals[0].id } : {}), source: "shop" });
  const [request, setRequest] = useState<{
    name: string;
    quote: boolean;
    qty: number;
    itemId: string | null;
  } | null>(null);
  const [search, setSearch] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  useEffect(() => rehydrateStores(), []);

  if (!shop) {
    return (
      <div className="grid min-h-dvh place-items-center bg-bg p-6 text-center">
        <div>
          <p className="text-lg font-semibold">Shop not found</p>
          <Link
            to="/"
            className="mt-4 inline-flex h-11 items-center rounded-full bg-fg px-6 text-sm font-semibold text-bg"
          >
            Back to map
          </Link>
        </div>
      </div>
    );
  }

  const cat = categoryById(shop.category);
  const kind = kindById(shop.kind);
  const Icon = iconFor(shop);
  const b2b = shop.kind !== "shop";
  const items = itemsFor(shop);
  const deals = now ? activeDeals(shop, now) : [];
  const open = now ? isOpen(shop.hours, new Date(now)) : null;
  const dist = origin ? distanceKm(origin, shop) : undefined;
  const top = deals.sort((a, b) => b.pct - a.pct)[0];

  function reserve(name: string, quote: boolean, qty = 1, itemId: string | null = null) {
    setRequest({ name, quote, qty, itemId });
  }

  const needle = search.trim().toLowerCase();
  const matched = needle
    ? liveItems.filter((item) =>
        [item.name, item.category, item.description].some((value) =>
          value?.toLowerCase().includes(needle),
        ),
      )
    : liveItems;
  const fallback = "More from this shop";
  const groups = [...new Set(matched.map((item) => item.category ?? fallback))]
    .sort((a, b) => Number(a === fallback) - Number(b === fallback))
    .map(
      (category) =>
        [category, matched.filter((item) => (item.category ?? fallback) === category)] as const,
    );

  return (
    <div className="min-h-dvh bg-bg pb-32 lg:pb-10">
      <div className="relative mx-auto max-w-2xl lg:max-w-6xl lg:px-6 lg:pt-4">
        <div className="lg:grid lg:grid-cols-[368px_minmax(0,1fr)] lg:items-start lg:gap-8">
          <div className="lg:sticky lg:top-4">
            <div className="relative h-60 sm:h-72 lg:h-64 lg:overflow-hidden lg:rounded-[28px]">
              <img src={shop.photoUrl || cat.image} alt="" className="size-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/30 to-bg/50" />
              <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3 pt-[max(12px,env(safe-area-inset-top))]">
                <button
                  type="button"
                  onClick={() => navigate({ to: "/" })}
                  aria-label="Back to map"
                  className="glass grid size-11 place-items-center rounded-full"
                >
                  <ArrowLeft className="size-5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleSaved(shop.id)}
                  aria-pressed={saved}
                  aria-label={saved ? "Unsave" : "Save"}
                  className="glass grid size-11 place-items-center rounded-full"
                >
                  <Bookmark className={cn("size-5", saved && "fill-brand text-brand")} />
                </button>
              </div>
            </div>

            <div className="relative z-10 -mt-12 px-4 lg:mt-4 lg:px-1">
              {inReview && (
                <div className="mb-3 rounded-2xl border border-orange/40 bg-orange/10 px-3 py-2 text-xs font-semibold text-orange">
                  Preview — this shop is not public yet. Only you can see this page until a reviewer
                  approves it.
                </div>
              )}
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white"
                  style={{ background: kind.color }}
                >
                  <Icon className="size-3.5" strokeWidth={2.4} />
                  {kind.label.replace(/s$/, "")}
                </span>
                <span className="rounded-full border border-line-strong bg-bg/70 px-3 py-1 text-xs font-medium text-muted backdrop-blur">
                  {cat.label}
                </span>
              </div>
              <h1 className="mt-3 text-[28px] font-extrabold leading-tight tracking-tight">
                {shop.name}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                {shop.reviews > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <Star className="size-4 fill-orange text-orange" />
                    {shop.rating.toFixed(1)} ({shop.reviews})
                  </span>
                ) : (
                  <span className="rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold text-teal">
                    New on Bazaar
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-4" />
                  {shop.neighborhood}
                  {dist !== undefined ? ` · ${formatDistance(dist)}` : ""}
                </span>
                {open !== null && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1",
                      open ? "text-green" : "text-faint",
                    )}
                  >
                    <Clock3 className="size-4" />
                    {open ? "Open" : "Closed"} · {formatHours(shop.hours.open, shop.hours.close)}
                  </span>
                )}
              </p>

              {top && now && (
                <div className="grad-border mt-5 flex items-center gap-3 rounded-[20px] p-4">
                  <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-pink to-orange text-lg font-extrabold">
                    -{top.pct}%
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-bold">{top.title}</p>
                    <p className="text-sm text-orange tabular-nums">
                      {formatCountdown(dealEndsAt(top) - now)}
                    </p>
                  </div>
                </div>
              )}

              <div className="mt-5 hidden gap-2 lg:flex">
                <button
                  type="button"
                  onClick={() => directions(shop)}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-fg text-sm font-bold text-bg"
                >
                  <Navigation className="size-4 fill-bg" />
                  Directions
                </button>
                <Link
                  to="/bookings"
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-line-strong px-4 text-sm font-semibold"
                >
                  <CalendarCheck className="size-4" />
                  Bookings
                </Link>
              </div>

              <dl className="mt-4 hidden space-y-2 rounded-[20px] border border-line bg-surface p-3.5 text-[13px] lg:block">
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-wide text-faint">Address</dt>
                  <dd className="text-muted">{shop.address}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-wide text-faint">Hours</dt>
                  <dd className="text-muted">
                    {shop.hours.open === shop.hours.close
                      ? "Always open"
                      : formatHours(shop.hours.open, shop.hours.close)}
                  </dd>
                </div>
                {shop.phone ? (
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-faint">WhatsApp</dt>
                    <dd>
                      <a
                        href={`https://wa.me/${shop.phone.replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => void trackChat()}
                        className="inline-flex items-center gap-1.5 font-semibold text-teal"
                      >
                        <MessageCircle className="size-3.5" />
                        Message the shop
                      </a>
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>
          </div>

          <div className="px-4 lg:max-w-[760px] lg:px-0">
            <div className="mt-6 flex gap-1 rounded-full border border-line p-1 lg:mt-0">
              {(["catalog", "deals", "about"] as Tab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={cn(
                    "h-10 flex-1 rounded-full text-sm font-semibold capitalize",
                    tab === t ? "bg-fg text-bg" : "text-muted",
                  )}
                >
                  {t}
                  {t === "deals" && deals.length ? ` · ${deals.length}` : ""}
                </button>
              ))}
            </div>

            {tab === "catalog" && (
              <div className="mt-4 space-y-5">
                {liveItems.length > 0 && (
                  <div>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
                      <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search this shop"
                        aria-label="Search this shop"
                        className="h-11 w-full rounded-full border border-line bg-surface pl-10 pr-4 text-sm outline-none placeholder:text-faint focus:border-brand"
                      />
                    </div>

                    {matched.length === 0 ? (
                      <p className="mt-6 rounded-[20px] border border-line px-4 py-8 text-center text-sm text-muted">
                        Nothing here matches “{search}”.
                      </p>
                    ) : (
                      groups.map(([category, entries]) => (
                        <section key={category} className="mt-5">
                          <h2 className="px-1 text-[11px] font-bold uppercase tracking-wide text-faint">
                            {category}
                          </h2>
                          <ul className="mt-2 grid grid-cols-2 gap-2.5 xl:grid-cols-3">
                            {entries.map((item) => {
                              const qty = quantities[item.id] ?? 1;
                              const soldOut =
                                !item.available || (item.stock !== null && item.stock <= 0);
                              const priced = now
                                ? priceItem(item.price, liveDeals, item.id, qty, now)
                                : null;
                              const note = priced ? dealNote(priced) : null;
                              const capped = item.stock !== null ? Math.max(1, item.stock) : 99;
                              const setQty = (next: number) =>
                                setQuantities((current) => ({
                                  ...current,
                                  [item.id]: Math.min(capped, Math.max(1, next)),
                                }));
                              return (
                                <li
                                  key={item.id}
                                  className={cn(
                                    "overflow-hidden rounded-[20px] border border-line bg-surface",
                                    soldOut && "opacity-60",
                                  )}
                                >
                                  <div className="relative aspect-square bg-surface-2">
                                    {item.imageUrl ? (
                                      <img
                                        src={item.imageUrl}
                                        alt=""
                                        className="size-full object-cover"
                                      />
                                    ) : (
                                      <div className="grid size-full place-items-center text-faint">
                                        <Package className="size-7" />
                                      </div>
                                    )}
                                    {soldOut ? (
                                      <span className="absolute left-2 top-2 rounded-full bg-bg/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted">
                                        Sold out
                                      </span>
                                    ) : item.stock !== null && item.stock <= 5 ? (
                                      <span className="absolute left-2 top-2 rounded-full bg-orange px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                                        {item.stock} left
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="p-2.5">
                                    <p
                                      className={cn(
                                        "truncate text-sm font-semibold",
                                        soldOut && "line-through",
                                      )}
                                    >
                                      {item.name}
                                    </p>
                                    {item.description ? (
                                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted">
                                        {item.description}
                                      </p>
                                    ) : null}
                                    <p className="mt-1 flex flex-wrap items-baseline gap-1.5 text-sm font-bold tabular-nums">
                                      <span className={cn(priced?.was && "text-orange")}>
                                        {formatMoney(shop.city, priced?.price ?? item.price)}
                                      </span>
                                      {priced?.was ? (
                                        <span className="text-[11px] font-normal text-faint line-through">
                                          {formatMoney(shop.city, priced.was)}
                                        </span>
                                      ) : null}
                                      {item.unit ? (
                                        <span className="text-[11px] font-normal text-muted">
                                          / {item.unit}
                                        </span>
                                      ) : null}
                                    </p>
                                    {item.priceConfirmedAt ? (
                                      <p className="mt-0.5 text-[10px] text-faint">
                                        price checked {relativeTime(item.priceConfirmedAt, now ?? Date.now())}
                                      </p>
                                    ) : null}
                                    {note && !soldOut ? (
                                      <p className="mt-0.5 text-[11px] font-semibold text-teal">
                                        {note}
                                      </p>
                                    ) : null}
                                    {soldOut ? (
                                      <p className="mt-2 text-[11px] text-faint">
                                        Ask the shop when it is back
                                      </p>
                                    ) : (
                                      <div className="mt-2 flex items-center gap-1.5">
                                        <div className="flex items-center rounded-full border border-line">
                                          <button
                                            type="button"
                                            onClick={() => setQty(qty - 1)}
                                            disabled={qty <= 1}
                                            aria-label={`One fewer ${item.name}`}
                                            className="grid size-7 place-items-center rounded-full text-muted disabled:opacity-40"
                                          >
                                            <Minus className="size-3.5" />
                                          </button>
                                          <span className="min-w-5 text-center text-xs font-semibold tabular-nums">
                                            {qty}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => setQty(qty + 1)}
                                            disabled={qty >= capped}
                                            aria-label={`One more ${item.name}`}
                                            className="grid size-7 place-items-center rounded-full text-muted disabled:opacity-40"
                                          >
                                            <Plus className="size-3.5" />
                                          </button>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => reserve(item.name, b2b, qty, item.id)}
                                          className="h-8 flex-1 rounded-full bg-fg text-xs font-bold text-bg"
                                        >
                                          {b2b ? "Quote" : "Reserve"}
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </section>
                      ))
                    )}
                    {items.length > 0 && (
                      <p className="px-1 pt-1 text-[11px] font-bold uppercase tracking-wide text-faint">
                        Also in store
                      </p>
                    )}
                  </div>
                )}
                <ul className="space-y-2.5">
                  {items.map((it) => (
                    <li key={it.id} className="rounded-[20px] border border-line bg-surface p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold">{it.name}</p>
                          <p className="text-sm text-muted">{it.note}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-bold tabular-nums">
                            {formatMoney(shop.city, it.price)}
                          </p>
                          {b2b && it.wholesale && it.moq && (
                            <p className="text-xs text-teal">
                              {formatMoney(shop.city, it.wholesale)} at {it.moq}+
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span
                          className={cn("text-xs", it.stock < 8 ? "text-orange" : "text-faint")}
                        >
                          {it.stock < 8 ? `Only ${it.stock} left` : `${it.stock} in stock`}
                        </span>
                        {b2b ? (
                          <button
                            type="button"
                            onClick={() => reserve(it.name, true)}
                            className="h-9 rounded-full border border-line-strong px-4 text-sm font-semibold"
                          >
                            Request quote
                          </button>
                        ) : it.bookable ? (
                          <button
                            type="button"
                            onClick={() => reserve(it.name, false)}
                            className="h-9 rounded-full bg-fg px-4 text-sm font-semibold text-bg"
                          >
                            Reserve
                          </button>
                        ) : (
                          <span className="text-xs text-faint">Walk-in only</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {tab === "deals" && (
              <ul className="mt-4 space-y-2.5">
                {deals.length === 0 && (
                  <li className="rounded-[20px] border border-line px-4 py-10 text-center text-sm text-muted">
                    No live deals right now.
                  </li>
                )}
                {deals.map((d) => (
                  <li key={d.id} className="rounded-[20px] border border-line bg-surface p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-bold">{d.title}</p>
                      <span className="rounded-full bg-gradient-to-r from-pink to-orange px-3 py-1 text-sm font-extrabold">
                        -{d.pct}%
                      </span>
                    </div>
                    {d.detail && <p className="mt-1 text-sm text-muted">{d.detail}</p>}
                    {now && (
                      <p className="mt-2 text-sm font-medium text-orange tabular-nums">
                        {formatCountdown(dealEndsAt(d) - now)}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {tab === "about" && (
              <div className="mt-4 space-y-3 rounded-[20px] border border-line bg-surface p-4 text-sm">
                <p className="text-muted">{shop.blurb}</p>
                <p>
                  <span className="text-faint">Address</span>
                  <br />
                  {shop.address}
                </p>
                <p>
                  <span className="text-faint">Hours</span>
                  <br />
                  {shop.hours.open === shop.hours.close
                    ? "Always open"
                    : formatHours(shop.hours.open, shop.hours.close)}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {shop.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full border border-line px-3 py-1 text-xs text-muted"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <ReviewsBlock slug={shop.id} />
                {b2b && (
                  <p className="rounded-2xl bg-raised p-3 text-muted">
                    {kind.blurb}. Use “Request quote” on any item to start a supplier conversation.
                  </p>
                )}
                {shop.phone && (
                  <a
                    href={`https://wa.me/${shop.phone.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => void trackChat()}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-line-strong px-4 font-semibold"
                  >
                    <MessageCircle className="size-4" />
                    WhatsApp
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {request ? (
        <RequestSheet
          itemName={request.name}
          defaultQty={request.qty}
          kind={request.quote ? "quote" : "reserve"}
          shopName={shop.name}
          city={shop.city}
          listPrice={
            liveItems.find((entry) => entry.id === request.itemId)?.price ??
            liveItems.find((entry) => entry.name === request.name)?.price ??
            items.find((entry) => entry.name === request.name)?.price ??
            null
          }
          itemId={request.itemId}
          deals={liveDeals}
          now={now ?? 0}
          onClose={() => setRequest(null)}
          onSubmit={(details) => {
            addBooking({
              shopId: shop.id,
              shopName: shop.name,
              itemName: request.name,
              qty: details.qty,
              kind: request.quote ? "quote" : "reserve",
              customerName: details.customerName,
              contact: details.contact,
              note: details.note,
            });
            toast.success(
              request.quote
                ? `Quote requested: ${request.name}`
                : `Reserved: ${details.qty} × ${request.name}. Pay at the shop.`,
            );
            setRequest(null);
          }}
        />
      ) : null}

      <div className="glass fixed inset-x-0 bottom-0 z-30 border-x-0 border-b-0 p-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
        <div className="mx-auto flex max-w-2xl gap-2">
          <button
            type="button"
            onClick={() => directions(shop)}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-fg text-[15px] font-bold text-bg"
          >
            <Navigation className="size-4 fill-bg" />
            Directions
          </button>
          <Link
            to="/bookings"
            className="inline-flex h-12 items-center gap-2 rounded-full border border-line-strong px-5 text-[15px] font-semibold"
          >
            <CalendarCheck className="size-4" />
            Bookings
          </Link>
        </div>
      </div>
    </div>
  );
}

type RequestDetails = { customerName: string; contact: string; note: string; qty: number };

type SheetPricing = {
  city: Shop["city"];
  listPrice: number | null;
  itemId: string | null;
  deals: LiveDeal[];
  now: number;
};

/** Name and phone before the request goes through — the shop needs someone to reply to. */
function RequestSheet({
  itemName,
  kind,
  shopName,
  defaultQty = 1,
  onClose,
  onSubmit,
  ...pricing
}: {
  itemName: string;
  kind: "reserve" | "quote";
  shopName: string;
  defaultQty?: number;
  onClose: () => void;
  onSubmit: (details: RequestDetails) => void;
} & SheetPricing) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [qty, setQty] = useState(defaultQty);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (name.trim().length < 2) {
      setError("Tell the shop your name");
      return;
    }
    if (phone.replace(/\D/g, "").length < 7) {
      setError("Add a phone number so the shop can reply");
      return;
    }
    onSubmit({ customerName: name.trim(), contact: phone.trim(), note: note.trim(), qty });
  }

  const preview =
    pricing.listPrice !== null && kind === "reserve"
      ? priceItem(pricing.listPrice, pricing.deals, pricing.itemId, qty, pricing.now)
      : null;

  const input =
    "h-11 w-full rounded-xl border border-line bg-bg px-3.5 text-sm outline-none placeholder:text-faint focus:border-brand";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={kind === "quote" ? `Ask ${shopName} for a quote` : `Reserve ${itemName}`}
        className="w-full max-w-md rounded-t-3xl border border-line bg-surface p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-bold tracking-tight">
              {kind === "quote" ? "Ask for a quote" : "Reserve it"}
            </p>
            <p className="mt-0.5 truncate text-sm text-muted">
              {qty} × {itemName} · {shopName}
            </p>
            {preview ? (
              <p className="mt-1 flex flex-wrap items-baseline gap-1.5 text-sm font-semibold tabular-nums">
                <span className={cn(preview.was && "text-orange")}>
                  {formatMoney(pricing.city, preview.price * qty)}
                </span>
                {preview.was ? (
                  <>
                    <span className="text-xs font-normal text-faint line-through">
                      {formatMoney(pricing.city, preview.was * qty)}
                    </span>
                    <span className="text-xs font-semibold text-teal">
                      −{preview.pct}% deal
                    </span>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-muted"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2">
          <input
            className={input}
            placeholder="Your name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="Your name"
            autoFocus
          />
          <input
            className={input}
            placeholder="Phone or WhatsApp"
            inputMode="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            aria-label="Phone or WhatsApp"
          />
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted">How many</span>
            <input
              type="number"
              min={1}
              max={99}
              className="h-11 w-20 rounded-xl border border-line bg-bg px-3 text-sm tabular-nums outline-none focus:border-brand"
              value={qty}
              onChange={(event) => setQty(Math.max(1, Math.min(99, +event.target.value || 1)))}
              aria-label="Quantity"
            />
          </div>
          <input
            className={input}
            placeholder={kind === "quote" ? "What you need, in your words" : "Note (optional)"}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            aria-label="Note"
          />
          {error ? <p className="text-xs text-orange">{error}</p> : null}
          <button
            type="button"
            onClick={submit}
            className="h-12 w-full rounded-full bg-fg text-sm font-bold text-bg"
          >
            {kind === "quote" ? "Send quote request" : "Send reservation"}
          </button>
          <p className="text-center text-[11px] text-faint">
            {preview
              ? "The price above is held for this request. Pay at the shop."
              : "The shop sees your name and number so they can reply."}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Published reviews for this shop. Only confirmed bookings can leave one. */
function ReviewsBlock({ slug }: { slug: string }) {
  const reviews = useShopReviews(slug);
  if (!reviews || reviews.count === 0) {
    return (
      <div className="rounded-2xl border border-line px-3 py-3">
        <p className="text-xs font-bold uppercase tracking-wide text-faint">Reviews</p>
        <p className="mt-1 text-sm text-muted">
          No reviews yet — Bazaar only shows reviews from confirmed bookings.
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-line px-3 py-3">
      <div className="flex items-baseline justify-between">
        <p className="text-xs font-bold uppercase tracking-wide text-faint">Reviews</p>
        <p className="text-sm font-semibold">
          {reviews.average.toFixed(1)}
          <span className="text-muted"> · {reviews.count}</span>
        </p>
      </div>
      <ul className="mt-2 space-y-2.5">
        {reviews.items.slice(0, 5).map((review) => (
          <li key={review.id} className="border-t border-line pt-2 first:border-0 first:pt-0">
            <p className="flex items-center gap-1 text-xs font-semibold">
              {review.authorName}
              <span className="ml-1 flex gap-0.5">
                {Array.from({ length: review.rating }).map((_, index) => (
                  <Star key={index} className="size-3 fill-orange text-orange" />
                ))}
              </span>
              <span className="ml-auto font-normal text-faint">{relativeTime(review.at)}</span>
            </p>
            {review.text ? <p className="mt-1 text-sm text-muted">{review.text}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
