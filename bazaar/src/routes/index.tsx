import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Bookmark,
  CalendarCheck,
  Car,
  Clock3,
  ExternalLink,
  Flame,
  Footprints,
  LocateFixed,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Mark } from "@/components/brand";
import { BottomSheet } from "@/components/bottom-sheet";
import { PostDeal } from "@/components/post-deal";
import { AccountChip } from "@/components/account-chip";
import { ShopCard } from "@/components/shop-card";
import { ShopPanel } from "@/components/shop-panel";
import { ShopMap, type RouteSummary } from "@/components/shop-map";
import {
  MobileNav,
  MOBILE_NAV_HEIGHT,
  usePendingView,
  type MobileView,
} from "@/components/mobile-nav";
import { MobileFeed } from "@/components/mobile-feed";
import {
  activeDeals,
  categories,
  categoryById,
  cities,
  cityById,
  kinds,
  type CategoryId,
  type CityId,
  type KindId,
} from "@/data/catalog";
import { distanceKm, formatDistance, isOpen } from "@/lib/geo";
import { getPosition, useMedia, useNow, useStartDirections } from "@/lib/hooks";
import { rehydrateStores, useAllShops, useBookings, useNav, useSaved } from "@/lib/stores";
import { cn } from "@/lib/cn";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const navigate = useNavigate();
  const pendingView = usePendingView((s) => s.pending);
  const setPendingView = usePendingView((s) => s.setPending);
  const now = useNow();
  const desktop = useMedia("(min-width: 1024px)");
  const allShops = useAllShops();
  const [cityId, setCityId] = useState<CityId>("lagos");
  const [kind, setKind] = useState<KindId | null>(null);
  const [category, setCategory] = useState<CategoryId | null>(null);
  const [dealsOnly, setDealsOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [snap, setSnap] = useState(1);
  const [sheetH, setSheetH] = useState(300);
  const [recenter, setRecenter] = useState(0);
  const [route, setRoute] = useState<RouteSummary | null>(null);
  const [center, setCenter] = useState({ lat: 6.5, lng: 3.38 });
  const [posting, setPosting] = useState(false);
  const [mobileView, setMobileView] = useState<MobileView>("explore");

  const { origin, routeTo, profile, setOrigin, setProfile, endRoute } = useNav();
  const directions = useStartDirections();
  const savedIds = useSaved((s) => s.ids);
  const toggleSaved = useSaved((s) => s.toggle);
  const bookings = useBookings((s) => s.items.length);

  useEffect(() => rehydrateStores(), []);

  // Escape closes the desktop detail column, the way a panel usually behaves.
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(undefined);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  useEffect(() => {
    if (!pendingView) return;
    setPendingView(null);
    setMobileView(pendingView);
    if (pendingView === "map") setSnap(0);
  }, [pendingView, setPendingView]);

  const city = cityById(cityId);
  const point = origin ?? { lat: city.lat, lng: city.lng };
  const routeShop = routeTo ? (allShops.find((s) => s.id === routeTo) ?? null) : null;
  const feedOpen = !desktop && mobileView !== "map";

  // arriving from a detail page with a route: jump to that city and tuck the sheet away
  useEffect(() => {
    if (routeShop) {
      setCityId(routeShop.city);
      setSnap(0);
      setSelectedId(undefined);
    }
  }, [routeShop?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = allShops.filter((s) => s.city === cityId);
    if (kind) list = list.filter((s) => s.kind === kind);
    if (category) list = list.filter((s) => s.category === category);
    if (dealsOnly && now) list = list.filter((s) => activeDeals(s, now).length > 0);
    if (openOnly && now) list = list.filter((s) => isOpen(s.hours, new Date(now)));
    if (savedOnly) list = list.filter((s) => savedIds.includes(s.id));
    if (q)
      list = list.filter((s) =>
        [s.name, s.neighborhood, s.address, s.blurb, categoryById(s.category).label, ...s.tags]
          .join(" ")
          .toLowerCase()
          .includes(q),
      );
    return [...list].sort((a, b) => distanceKm(point, a) - distanceKm(point, b));
  }, [
    allShops,
    cityId,
    kind,
    category,
    dealsOnly,
    openOnly,
    savedOnly,
    savedIds,
    query,
    now,
    point.lat,
    point.lng,
  ]);

  const dealCount = now
    ? allShops.filter((s) => s.city === cityId && activeDeals(s, now).length > 0).length
    : 0;

  const selected = selectedId ? visible.find((s) => s.id === selectedId) : undefined;

  const pick = useCallback((id: string | undefined) => {
    setSelectedId(id);
    if (id) {
      setSnap((s) => (s === 0 || s === 3 ? 1 : s));
      requestAnimationFrame(() =>
        document
          .getElementById(`shop-${id}`)
          ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      );
    }
  }, []);

  async function locate() {
    const p = await getPosition();
    if (!p) return toast.error("Couldn’t get your location. Check browser permission.");
    setOrigin(p);
    setRecenter((n) => n + 1);
  }

  const padding = useMemo(
    () =>
      desktop
        ? { top: 80, bottom: 20, left: selectedId ? 850 : 430, right: 20 }
        : {
            top: 150,
            bottom: routeShop ? MOBILE_NAV_HEIGHT : sheetH + MOBILE_NAV_HEIGHT,
            left: 0,
            right: 0,
          },
    [desktop, sheetH, routeShop, selectedId],
  );

  const mapsUrl =
    routeShop && origin
      ? `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${routeShop.lat},${routeShop.lng}&travelmode=${profile === "walking" ? "walking" : "driving"}`
      : "#";

  return (
    <div className="fixed inset-0 overflow-hidden bg-bg">
      <div className={cn("absolute inset-0", feedOpen && "invisible")}>
        <ShopMap
          shops={routeShop ? [routeShop] : visible}
          city={city}
          selectedId={routeShop ? routeShop.id : selectedId}
          origin={origin}
          routeTarget={routeShop}
          profile={profile}
          now={now}
          padding={padding}
          recenter={recenter}
          onSelect={pick}
          onRoute={setRoute}
          onCenter={setCenter}
        />
      </div>

      {/* top overlay */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-bg/90 via-bg/50 to-transparent pb-6 pt-[max(12px,env(safe-area-inset-top))]",
          feedOpen && "hidden",
        )}
      >
        <div className="pointer-events-auto flex items-center gap-2 px-3">
          <Mark className="size-11 shrink-0 rounded-full" />
          <label className="glass relative flex h-11 min-w-0 flex-1 items-center rounded-full">
            <Search className="pointer-events-none absolute left-3.5 size-4 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="h-full w-full rounded-full bg-transparent pl-10 pr-4 text-[15px] outline-none placeholder:text-faint"
            />
          </label>
          <select
            aria-label="City"
            value={cityId}
            onChange={(e) => {
              setCityId(e.target.value as CityId);
              setSelectedId(undefined);
              endRoute();
            }}
            className="glass h-11 w-[104px] shrink-0 rounded-full px-3 text-sm font-medium outline-none"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id} className="bg-bg">
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => navigate({ to: "/bookings" })}
            aria-label="Bookings"
            className="glass relative grid size-11 shrink-0 place-items-center rounded-full"
          >
            <CalendarCheck className="size-[18px]" />
            {bookings > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-pink text-[10px] font-bold">
                {bookings}
              </span>
            )}
          </button>
          <AccountChip className="hidden lg:flex" />
        </div>
        <div className="no-scrollbar pointer-events-auto mt-2 flex gap-2 overflow-x-auto px-3 pb-1">
          <Link
            to="/deals"
            className="glass inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
          >
            <Flame className="size-3.5 text-orange" />
            Deals feed
          </Link>
          <Chip active={dealsOnly} onClick={() => setDealsOnly((v) => !v)} accent>
            <Flame className="size-3.5" />
            Deals{dealCount ? ` · ${dealCount}` : ""}
          </Chip>
          <Chip active={openOnly} onClick={() => setOpenOnly((v) => !v)}>
            <Clock3 className="size-3.5" />
            Open now
          </Chip>
          <Chip active={savedOnly} onClick={() => setSavedOnly((v) => !v)}>
            <Bookmark className="size-3.5" />
            Saved
          </Chip>
          <span className="mx-0.5 my-2 w-px shrink-0 bg-line-strong" />
          {kinds.map((k) => (
            <Chip
              key={k.id}
              active={kind === k.id}
              onClick={() => setKind(kind === k.id ? null : k.id)}
              dot={k.color}
            >
              {k.label}
            </Chip>
          ))}
          <span className="mx-0.5 my-2 w-px shrink-0 bg-line-strong" />
          {categories.map((c) => (
            <Chip
              key={c.id}
              active={category === c.id}
              onClick={() => setCategory(category === c.id ? null : c.id)}
            >
              {c.label}
            </Chip>
          ))}
        </div>
      </div>

      {/* floating map buttons ride above the sheet */}
      <div
        className={cn(
          "absolute right-3 z-20 flex flex-col gap-2 lg:!bottom-6",
          feedOpen && "hidden",
        )}
        style={{ bottom: (routeShop ? 220 : sheetH + 12) + (desktop ? 0 : MOBILE_NAV_HEIGHT) }}
      >
        {!routeShop && (
          <button
            type="button"
            onClick={() => setPosting(true)}
            aria-label="Post a deal"
            className="grid h-12 place-items-center rounded-full bg-fg px-4 text-bg shadow-lift"
          >
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <Plus className="size-4" />
              Post deal
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={locate}
          aria-label="Centre on my location"
          className="glass grid size-12 place-items-center self-end rounded-full shadow-lift"
        >
          <LocateFixed className="size-5" />
        </button>
      </div>

      {!feedOpen &&
        (routeShop ? (
          <RouteCard
            name={routeShop.name}
            route={route}
            profile={profile}
            onProfile={setProfile}
            onEnd={() => {
              endRoute();
              setSnap(1);
              setRoute(null);
            }}
            onDetail={() => navigate({ to: "/shop/$id", params: { id: routeShop.id } })}
            mapsUrl={mapsUrl}
          />
        ) : (
          <BottomSheet
            snap={snap}
            onSnap={setSnap}
            onHeight={setSheetH}
            header={
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[15px] font-bold">
                    {visible.length} {visible.length === 1 ? "place" : "places"} in {city.name}
                  </p>
                  <p className="text-xs text-muted">
                    {origin ? "Sorted by distance from you" : "Sorted from the city centre"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <AccountChip className="lg:hidden" />
                  <button
                    type="button"
                    onClick={() => setSnap(snap >= 2 ? 1 : 3)}
                    className="hidden h-8 rounded-full border border-line px-3 text-xs font-medium text-muted sm:max-lg:inline-flex sm:items-center"
                  >
                    {snap >= 2 ? "Less" : "More"}
                  </button>
                </div>
              </div>
            }
          >
            <div className="flex flex-col gap-2 pb-4">
              {visible.length === 0 ? (
                <p className="rounded-2xl border border-line px-4 py-10 text-center text-sm text-muted">
                  Nothing matches. Clear a filter or switch city.
                </p>
              ) : (
                visible.map((shop) => (
                  <ShopCard
                    key={shop.id}
                    shop={shop}
                    distanceKm={distanceKm(point, shop)}
                    now={now}
                    saved={savedIds.includes(shop.id)}
                    active={shop.id === selectedId}
                    onOpen={() =>
                      desktop
                        ? pick(shop.id)
                        : navigate({ to: "/shop/$id", params: { id: shop.id } })
                    }
                    onToggleSave={() => toggleSaved(shop.id)}
                  />
                ))
              )}
            </div>
          </BottomSheet>
        ))}

      {desktop && selected && !routeShop && (
        <ShopPanel
          shop={selected}
          distanceKm={distanceKm(point, selected)}
          now={now}
          saved={savedIds.includes(selected.id)}
          onToggleSave={() => toggleSaved(selected.id)}
          onClose={() => setSelectedId(undefined)}
          onDirections={() => directions(selected)}
        />
      )}

      {feedOpen && (
        <MobileFeed
          view={mobileView === "deals" ? "deals" : mobileView === "saved" ? "saved" : "explore"}
          shops={visible}
          savedShops={allShops.filter((shop) => savedIds.includes(shop.id))}
          city={city}
          now={now}
          point={point}
          savedIds={savedIds}
          query={query}
          onQuery={setQuery}
          onCity={(id) => {
            setCityId(id);
            setSelectedId(undefined);
            endRoute();
          }}
          onOpen={(id) => navigate({ to: "/shop/$id", params: { id } })}
          onToggleSave={toggleSaved}
        />
      )}

      <MobileNav
        view={mobileView}
        bookings={bookings}
        onSelect={(next) => {
          setMobileView(next);
          if (next === "map") setSnap(0);
        }}
        onBookings={() => navigate({ to: "/bookings" })}
      />

      {posting && (
        <PostDeal
          center={center}
          city={cityId}
          onClose={() => setPosting(false)}
          onCreated={(id) => {
            setKind(null);
            setCategory(null);
            setDealsOnly(false);
            setSavedOnly(false);
            setOpenOnly(false);
            setQuery("");
            setTimeout(() => pick(id), 300);
          }}
        />
      )}
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
  accent,
  dot,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  accent?: boolean;
  dot?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold",
        active
          ? accent
            ? "bg-gradient-to-r from-pink to-orange text-white"
            : "bg-fg text-bg"
          : "glass text-fg",
      )}
    >
      {dot && <span className="size-2 rounded-full" style={{ background: dot }} />}
      {children}
    </button>
  );
}

function RouteCard({
  name,
  route,
  profile,
  onProfile,
  onEnd,
  onDetail,
  mapsUrl,
}: {
  name: string;
  route: RouteSummary | null;
  profile: "walking" | "driving";
  onProfile: (p: "walking" | "driving") => void;
  onEnd: () => void;
  onDetail: () => void;
  mapsUrl: string;
}) {
  return (
    <section className="glass fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-20 rounded-[28px] p-4 shadow-lift lg:inset-x-auto lg:bottom-4 lg:left-4 lg:w-[400px]">
      <div className="flex items-start justify-between gap-3">
        <button type="button" onClick={onDetail} className="min-w-0 text-left">
          <p className="text-xs font-medium text-muted">Directions to</p>
          <h2 className="truncate text-lg font-bold">{name}</h2>
        </button>
        <button
          type="button"
          onClick={onEnd}
          aria-label="End route"
          className="grid size-10 shrink-0 place-items-center rounded-full border border-line"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-3 flex items-end gap-4">
        <div>
          <p className="grad-text text-3xl font-extrabold tabular-nums">
            {route ? `${route.min} min` : "…"}
          </p>
          <p className="text-sm text-muted">
            {route
              ? `${formatDistance(route.km)}${route.fallback ? " · straight line" : ""}`
              : "Finding the best route"}
          </p>
        </div>
        <div className="ml-auto flex rounded-full border border-line p-1">
          {(
            [
              ["driving", Car],
              ["walking", Footprints],
            ] as const
          ).map(([p, Icon]) => (
            <button
              key={p}
              type="button"
              onClick={() => onProfile(p)}
              aria-label={p}
              aria-pressed={profile === p}
              className={cn(
                "grid size-10 place-items-center rounded-full",
                profile === p ? "bg-fg text-bg" : "text-muted",
              )}
            >
              <Icon className="size-[18px]" />
            </button>
          ))}
        </div>
      </div>
      {route?.steps[0] && (
        <p className="mt-3 rounded-2xl bg-surface px-3.5 py-2.5 text-sm text-muted">
          Start: <span className="text-fg">{route.steps[0]}</span>
        </p>
      )}
      <a
        href={mapsUrl}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-fg text-[15px] font-semibold text-bg"
      >
        <ExternalLink className="size-4" />
        Open in Google Maps
      </a>
    </section>
  );
}
