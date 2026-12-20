import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useSellerMutations, useSellerOverview, useSellerShops } from "@/lib/convex/hooks";
import type { SellerOverview, SellerShop } from "@/lib/seller/types";

type SellerState = {
  shops: SellerShop[];
  overview: SellerOverview | null;
  loading: boolean;
  error: string | null;
  markSeen: () => void;
};

const SellerContext = createContext<SellerState | null>(null);

export function useSeller() {
  const value = useContext(SellerContext);
  if (!value) throw new Error("useSeller must be used inside SellerProvider");
  return value;
}

/**
 * Live view of the seller's shops and insights.
 *
 * Both values are Convex subscriptions, so a confirm, a new request or an item
 * edit shows up in every open tab — including a change the WhatsApp agent made —
 * without polling. `undefined` from `useQuery` means "still loading".
 */
export function SellerProvider({ children }: { children: ReactNode }) {
  const shops = useSellerShops();
  const overview = useSellerOverview();
  const { markSeen: markSeenMutation } = useSellerMutations();

  const markSeen = useCallback(() => {
    void markSeenMutation({}).catch(() => undefined);
  }, [markSeenMutation]);

  const value = useMemo<SellerState>(
    () => ({
      shops: shops ?? [],
      overview: overview ?? null,
      loading: shops === undefined || overview === undefined,
      error: null,
      markSeen,
    }),
    [shops, overview, markSeen],
  );

  return <SellerContext.Provider value={value}>{children}</SellerContext.Provider>;
}

export function shopInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}
