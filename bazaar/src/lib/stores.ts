import { create } from "zustand";
import { persist } from "zustand/middleware";
import { seedShops, type Shop } from "@/data/catalog";
import { syncBooking, syncBookingRemove, syncSave, useConvexShops, type BookingDetails } from "@/lib/convex";

type SavedState = { ids: string[]; toggle: (id: string) => void };
export const useSaved = create<SavedState>()(
  persist(
    (set, get) => ({
      ids: [],
      toggle: (id) => {
        const saved = !get().ids.includes(id);
        set({ ids: saved ? [id, ...get().ids] : get().ids.filter((x) => x !== id) });
        syncSave(id, saved);
      },
    }),
    { name: "bazaar-saved", skipHydration: true },
  ),
);

export type Booking = {
  id: string;
  shopId: string;
  shopName: string;
  itemName: string;
  qty: number;
  kind: "reserve" | "quote";
  at: number;
  /** Convex row id, once the request has reached the backend. */
  remoteId?: string;
} & BookingDetails;
type BookingState = {
  items: Booking[];
  add: (b: Omit<Booking, "id" | "at" | "remoteId">) => void;
  remove: (id: string) => void;
};
export const useBookings = create<BookingState>()(
  persist(
    (set, get) => ({
      items: [],
      add: (b) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        set({ items: [{ ...b, id, at: Date.now() }, ...get().items] });
        void syncBooking(b.shopId, b.itemName, b.qty, b.kind, {
          customerName: b.customerName,
          contact: b.contact,
          note: b.note,
        }).then((remoteId) => {
          if (!remoteId) return;
          set({ items: get().items.map((x) => (x.id === id ? { ...x, remoteId } : x)) });
        });
      },
      remove: (id) => {
        const item = get().items.find((x) => x.id === id);
        set({ items: get().items.filter((x) => x.id !== id) });
        if (item?.remoteId) syncBookingRemove(item.remoteId);
      },
    }),
    { name: "bazaar-bookings", skipHydration: true },
  ),
);

type MineState = { shops: Shop[]; add: (s: Shop) => void };
export const useMine = create<MineState>()(
  persist(
    (set, get) => ({ shops: [], add: (s) => set({ shops: [s, ...get().shops] }) }),
    { name: "bazaar-mine", skipHydration: true },
  ),
);

export type Profile = "walking" | "driving";
type NavState = {
  origin: { lat: number; lng: number } | null;
  routeTo: string | null;
  profile: Profile;
  setOrigin: (o: { lat: number; lng: number } | null) => void;
  startRoute: (id: string) => void;
  endRoute: () => void;
  setProfile: (p: Profile) => void;
};
export const useNav = create<NavState>()((set) => ({
  origin: null,
  routeTo: null,
  profile: "driving",
  setOrigin: (origin) => set({ origin }),
  startRoute: (routeTo) => set({ routeTo }),
  endRoute: () => set({ routeTo: null }),
  setProfile: (profile) => set({ profile }),
}));

export function useAllShops(): Shop[] {
  const remote = useConvexShops();
  const mine = useMine((s) => s.shops);
  if (remote && remote.length > 0) return remote;
  return [...mine, ...seedShops];
}

export function rehydrateStores() {
  void useSaved.persist.rehydrate();
  void useBookings.persist.rehydrate();
  void useMine.persist.rehydrate();
}
