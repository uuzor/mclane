import { useEffect, useState, type ComponentType } from "react";
import type { City, Shop } from "@/data/catalog";
import type { Profile } from "@/lib/stores";

export type RouteSummary = { km: number; min: number; steps: string[]; fallback: boolean };

export type ShopMapProps = {
  shops: Shop[];
  city: City;
  selectedId?: string;
  origin: { lat: number; lng: number } | null;
  routeTarget: Shop | null;
  profile: Profile;
  now: number | null;
  padding: { top: number; bottom: number; left: number; right: number };
  recenter: number;
  onSelect: (id: string | undefined) => void;
  onRoute: (summary: RouteSummary | null) => void;
  onCenter: (c: { lat: number; lng: number }) => void;
};

export function ShopMap(props: ShopMapProps) {
  const [Canvas, setCanvas] = useState<ComponentType<ShopMapProps> | null>(null);
  useEffect(() => {
    let alive = true;
    import("./shop-map-canvas").then((m) => alive && setCanvas(() => m.ShopMapCanvas));
    return () => {
      alive = false;
    };
  }, []);
  if (!Canvas) return <div className="h-full w-full animate-pulse bg-raised" aria-hidden="true" />;
  return <Canvas {...props} />;
}
