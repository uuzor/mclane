import { useEffect, useState } from "react";
import { ConvexClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { seedShops, type Shop } from "@/data/catalog";
import { reportError } from "@/lib/observability";

const url = String(
  (import.meta.env as Record<string, string | undefined>).VITE_CONVEX_URL ?? "",
).trim();

/** Convex is the shared backend when VITE_CONVEX_URL is set; otherwise the app runs local-only. */
export const convexEnabled = url.length > 0;

let client: ConvexClient | null = null;

function getClient() {
  if (!convexEnabled || typeof window === "undefined") return null;
  if (!client) {
    try {
      client = new ConvexClient(url);
    } catch (error) {
      reportError(error, { integration: "convex", area: "client" });
      return null;
    }
  }
  return client;
}

export function deviceId() {
  if (typeof window === "undefined") return "server";
  const key = "bazaar-device";
  let id = window.localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID?.() ?? `dev-${Date.now()}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

type SeedShop = {
  slug: string;
  name: string;
  kind: Shop["kind"];
  category: Shop["category"];
  city: Shop["city"];
  neighborhood: string;
  address: string;
  lat: number;
  lng: number;
  rating: number;
  reviews: number;
  open: number;
  close: number;
  blurb: string;
  tags: string[];
  deals: { title: string; detail: string; pct: number; endsInMin: number }[];
};

const listShops = makeFunctionReference<"query", { city?: string }, Shop[]>("shops:list");
const seed = makeFunctionReference<"mutation", { shops: SeedShop[] }, number>("shops:seed");
const postShop = makeFunctionReference<
  "mutation",
  {
    slug: string;
    name: string;
    kind: Shop["kind"];
    category: Shop["category"];
    city: Shop["city"];
    neighborhood: string;
    address: string;
    lat: number;
    lng: number;
    blurb: string;
    tags: string[];
    phone?: string;
    ownerToken: string;
    deal: { title: string; detail: string; pct: number; endsAt: number };
  },
  string
>("shops:post");
const setSave = makeFunctionReference<
  "mutation",
  { shopSlug: string; deviceId: string; saved: boolean },
  boolean
>("saves:set");
const addBooking = makeFunctionReference<
  "mutation",
  {
    shopSlug: string;
    itemName: string;
    qty: number;
    kind: "reserve" | "quote";
    deviceId: string;
    customerName?: string;
    contact?: string;
    note?: string;
  },
  string
>("bookings:add");
const removeBooking = makeFunctionReference<
  "mutation",
  { id: string; deviceId: string },
  boolean
>("bookings:remove");
const listBookings = makeFunctionReference<
  "query",
  { deviceId: string },
  BookingRow[]
>("bookings:list");

function seedPayload(): SeedShop[] {
  return seedShops.map((shop) => ({
    slug: shop.id,
    name: shop.name,
    kind: shop.kind,
    category: shop.category,
    city: shop.city,
    neighborhood: shop.neighborhood,
    address: shop.address,
    lat: shop.lat,
    lng: shop.lng,
    rating: shop.rating,
    reviews: shop.reviews,
    open: shop.hours.open,
    close: shop.hours.close,
    blurb: shop.blurb,
    tags: shop.tags,
    deals: shop.deals.map((deal) => ({
      title: deal.title,
      detail: deal.detail ?? "",
      pct: deal.pct,
      endsInMin: deal.endsInMin ?? 60,
    })),
  }));
}

/** Live shop + deal feed. Returns null until the first snapshot (or when Convex is off). */
export function useConvexShops() {
  const [shops, setShops] = useState<Shop[] | null>(null);

  useEffect(() => {
    const convex = getClient();
    if (!convex) return;

    let active = true;
    const stop = convex.onUpdate(
      listShops,
      {},
      (rows) => {
        if (!active) return;
        setShops(rows);
        if (rows.length === 0) {
          void convex.mutation(seed, { shops: seedPayload() }).catch((error) => {
            reportError(error, { integration: "convex", area: "seed" });
          });
        }
      },
      (error) => reportError(error, { integration: "convex", area: "shop-feed" }),
    );

    return () => {
      active = false;
      stop();
    };
  }, []);

  return shops;
}

export function syncPostShop(shop: Shop) {
  const convex = getClient();
  if (!convex) return;
  const deal = shop.deals[0];
  if (!deal) return;

  void convex
    .mutation(postShop, {
      slug: shop.id,
      name: shop.name,
      kind: shop.kind,
      category: shop.category,
      city: shop.city,
      neighborhood: shop.neighborhood,
      address: shop.address,
      lat: shop.lat,
      lng: shop.lng,
      blurb: shop.blurb,
      tags: shop.tags,
      phone: shop.phone,
      ownerToken: deviceId(),
      deal: {
        title: deal.title,
        detail: deal.detail ?? "",
        pct: deal.pct,
        endsAt: deal.endsAt ?? Date.now() + (deal.endsInMin ?? 60) * 60_000,
      },
    })
    .catch((error) => reportError(error, { integration: "convex", area: "post-deal" }));
}

export function syncSave(shopId: string, saved: boolean) {
  const convex = getClient();
  if (!convex) return;
  void convex
    .mutation(setSave, { shopSlug: shopId, deviceId: deviceId(), saved })
    .catch((error) => reportError(error, { integration: "convex", area: "save" }));
}

export type BookingDetails = { customerName?: string; contact?: string; note?: string };

export type BookingStatus = "pending" | "confirmed" | "declined";

/** One of the buyer's requests, as the seller left it. */
export type BookingRow = {
  id: string;
  status: BookingStatus;
  reply: string | null;
  repliedAt: number | null;
};

/** Live status + seller reply for this device's requests, keyed by booking id. */
export function useConvexBookings() {
  const [rows, setRows] = useState<BookingRow[] | null>(null);

  useEffect(() => {
    const convex = getClient();
    if (!convex) return;

    let active = true;
    const stop = convex.onUpdate(
      listBookings,
      { deviceId: deviceId() },
      (next) => {
        if (active) setRows(next);
      },
      (error) => reportError(error, { integration: "convex", area: "booking-feed" }),
    );

    return () => {
      active = false;
      stop();
    };
  }, []);

  return rows;
}

export function syncBooking(
  shopId: string,
  itemName: string,
  qty: number,
  kind: "reserve" | "quote",
  details: BookingDetails = {},
) {
  const convex = getClient();
  if (!convex) return Promise.resolve<string | null>(null);
  return convex
    .mutation(addBooking, {
      shopSlug: shopId,
      itemName,
      qty,
      kind,
      deviceId: deviceId(),
      customerName: details.customerName || undefined,
      contact: details.contact || undefined,
      note: details.note || undefined,
    })
    .then((id) => String(id))
    .catch((error) => {
      reportError(error, { integration: "convex", area: "booking" });
      return null;
    });
}

export function syncBookingRemove(remoteId: string) {
  const convex = getClient();
  if (!convex) return;
  void convex
    .mutation(removeBooking, { id: remoteId, deviceId: deviceId() })
    .catch((error) => reportError(error, { integration: "convex", area: "booking" }));
}
