import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import { reportError } from "@/lib/observability";
import "mapbox-gl/dist/mapbox-gl.css";
import { bestDeal } from "@/data/catalog";
import { distanceKm } from "@/lib/geo";
import { isOpen } from "@/lib/geo";
import { MAPBOX_TOKEN, resolveMapStyle } from "@/lib/mapbox";
import { pinElement } from "./map-icons";
import type { ShopMapProps } from "./shop-map";

type Line = { type: "LineString"; coordinates: [number, number][] };
const EMPTY = { type: "FeatureCollection" as const, features: [] };
const reduce = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ShopMapCanvas(props: ShopMapProps) {
  const {
    shops,
    city,
    selectedId,
    origin,
    routeTarget,
    profile,
    now,
    padding,
    recenter,
    onSelect,
    onRoute,
    onCenter,
  } = props;
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const pins = useRef(new Map<string, HTMLElement>());
  const markers = useRef<mapboxgl.Marker[]>([]);
  const meRef = useRef<mapboxgl.Marker | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const cb = useRef({ onSelect, onRoute, onCenter });
  cb.current = { onSelect, onRoute, onCenter };
  const pad = useRef(padding);
  pad.current = padding;

  // init once
  useEffect(() => {
    if (!box.current || mapRef.current) return;
    const boxEl = box.current;
    let map: mapboxgl.Map | null = null;
    let cancelled = false;

    const boot = async () => {
      const style = await resolveMapStyle();
      if (cancelled) return;
      mapboxgl.accessToken = MAPBOX_TOKEN;
      map = new mapboxgl.Map({
        container: boxEl,
        style,
        center: [city.lng, city.lat],
        zoom: city.zoom,
        attributionControl: false,
        pitchWithRotate: false,
        dragRotate: false,
      });
      const live = map;
      live.addControl(new mapboxgl.AttributionControl({ compact: true }), "top-left");
      live.on("error", (e) => {
        if (!/unauthorized|forbidden|401|403|token/i.test(e.error?.message ?? "")) return;
        setFailed(true);
        reportError(e.error ?? new Error("map load failed"), { integration: "mapbox", area: "load" });
      });
      live.on("load", () => {
        live.addSource("route", { type: "geojson", lineMetrics: true, data: EMPTY });
        live.addLayer({
          id: "route-casing",
          type: "line",
          source: "route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#101114", "line-width": 11, "line-opacity": 0.9 },
        });
        live.addLayer({
          id: "route-line",
          type: "line",
          source: "route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-width": 6,
            "line-gradient": [
              "interpolate",
              ["linear"],
              ["line-progress"],
              0,
              "#7c5cff",
              0.55,
              "#ff4fa3",
              1,
              "#ff8a3d",
            ],
          },
        });
        setReady(true);
      });
      live.on("click", () => cb.current.onSelect(undefined));
      live.on("moveend", () => {
        const c = live.getCenter();
        cb.current.onCenter({ lat: c.lat, lng: c.lng });
      });
      mapRef.current = live;
    };
    void boot();

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keep the visible map area in sync with the bottom sheet / side panel
  useEffect(() => {
    mapRef.current?.setPadding(padding);
  }, [padding.top, padding.bottom, padding.left, padding.right]); // eslint-disable-line react-hooks/exhaustive-deps

  // pins
  const key = shops.map((s) => s.id).join("|");
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    markers.current.forEach((m) => m.remove());
    pins.current.clear();
    markers.current = shops.map((shop) => {
      const t = now ?? Date.now();
      const el = pinElement(shop, {
        deal: bestDeal(shop, t)?.pct,
        open: now ? isOpen(shop.hours, new Date(now)) : true,
        active: false,
      });
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        cb.current.onSelect(shop.id);
      });
      pins.current.set(shop.id, el);
      return new mapboxgl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([shop.lng, shop.lat])
        .addTo(map);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready, now === null]);

  // camera: city / filtered set
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || selectedId || routeTarget) return;
    if (shops.length === 0) {
      map.easeTo({ center: [city.lng, city.lat], zoom: city.zoom, duration: reduce() ? 0 : 700 });
      return;
    }
    const b = new mapboxgl.LngLatBounds();
    shops.forEach((s) => b.extend([s.lng, s.lat]));
    map.fitBounds(b, { padding: pad.current, maxZoom: 14.5, duration: reduce() ? 0 : 900 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, city.id, ready]);

  // select = highlight + auto-center above the sheet
  useEffect(() => {
    pins.current.forEach((el, id) => el.classList.toggle("is-active", id === selectedId));
    const map = mapRef.current;
    const shop = shops.find((s) => s.id === selectedId);
    if (!map || !ready || !shop || routeTarget) return;
    map.flyTo({
      center: [shop.lng, shop.lat],
      zoom: Math.max(map.getZoom(), 15),
      duration: reduce() ? 0 : 800,
      essential: true,
      padding: pad.current,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, ready]);

  // my location marker + recenter
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    meRef.current?.remove();
    meRef.current = null;
    if (!origin) return;
    const dot = document.createElement("div");
    dot.className = "me-dot";
    meRef.current = new mapboxgl.Marker({ element: dot })
      .setLngLat([origin.lng, origin.lat])
      .addTo(map);
  }, [origin?.lat, origin?.lng, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !recenter || !origin) return;
    map.flyTo({
      center: [origin.lng, origin.lat],
      zoom: 14.5,
      duration: reduce() ? 0 : 900,
      essential: true,
      padding: pad.current,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenter]);

  // routing: Mapbox Directions → gradient line
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const src = map.getSource("route") as mapboxgl.GeoJSONSource | undefined;
    if (!routeTarget || !origin) {
      src?.setData(EMPTY);
      cb.current.onRoute(null);
      return;
    }
    let cancel = false;
    (async () => {
      let geometry: Line = {
        type: "LineString",
        coordinates: [
          [origin.lng, origin.lat],
          [routeTarget.lng, routeTarget.lat],
        ],
      };
      const km = distanceKm(origin, routeTarget);
      let summary = {
        km,
        min: Math.max(1, Math.round((km / (profile === "walking" ? 4.8 : 22)) * 60)),
        steps: [] as string[],
        fallback: true,
      };
      try {
        const url = `https://api.mapbox.com/directions/v5/mapbox/${profile}/${origin.lng},${origin.lat};${routeTarget.lng},${routeTarget.lat}?geometries=geojson&overview=full&steps=true&access_token=${MAPBOX_TOKEN}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = (await res.json()) as {
            routes?: {
              distance: number;
              duration: number;
              geometry: Line;
              legs: { steps: { maneuver: { instruction: string } }[] }[];
            }[];
          };
          const r = data.routes?.[0];
          if (r) {
            geometry = r.geometry;
            summary = {
              km: r.distance / 1000,
              min: Math.max(1, Math.round(r.duration / 60)),
              steps: r.legs[0]?.steps.map((s) => s.maneuver.instruction).filter(Boolean) ?? [],
              fallback: false,
            };
          }
        }
      } catch (error) {
        // Straight line fallback: keep the route usable, but leave a trace.
        reportError(error, { area: "directions" });
      }
      if (cancel || !mapRef.current) return;
      src?.setData({ type: "Feature", properties: {}, geometry });
      cb.current.onRoute(summary);
      const b = new mapboxgl.LngLatBounds();
      geometry.coordinates.forEach((c) => b.extend(c));
      map.fitBounds(b, {
        padding: { top: 140, bottom: 260, left: 50, right: 50 },
        duration: reduce() ? 0 : 900,
        maxZoom: 16,
      });
    })();
    return () => {
      cancel = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeTarget?.id, origin?.lat, origin?.lng, profile, ready]);

  return (
    <div className="relative h-full w-full">
      <div ref={box} className="h-full w-full" />
      {failed && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-bg/95 p-6 text-center">
          <div className="max-w-xs">
            <p className="text-sm font-semibold">Map couldn’t load</p>
            <p className="mt-1 text-sm text-muted">
              Add your public token as VITE_MAPBOX_TOKEN in .env, then restart.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
