import type { StyleSpecification } from "mapbox-gl";

// VITE_MAPBOX_TOKEN comes from .env (see .env.example).
export const MAPBOX_TOKEN = String(
  (import.meta.env as Record<string, string | undefined>).VITE_MAPBOX_TOKEN ?? "",
).trim();

export const MAP_STYLE = "mapbox://styles/mapbox/dark-v11";

/**
 * Token-free dark basemap. A public Mapbox token can be scoped to a URL allowlist, in which case
 * the style document loads but every vector tile comes back 403 and the map renders pins on
 * nothing. Esri's dark canvas needs no key, so streets and labels still show.
 */
const ESRI = "https://services.arcgisonline.com/ArcGIS/rest/services/Canvas";

export const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    basemap: {
      type: "raster",
      tiles: [`${ESRI}/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`],
      tileSize: 256,
      maxzoom: 16,
      attribution: 'Esri, HERE, Garmin, © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    },
    labels: {
      type: "raster",
      tiles: [`${ESRI}/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`],
      tileSize: 256,
      maxzoom: 16,
    },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#0b0d12" } },
    { id: "basemap", type: "raster", source: "basemap" },
    { id: "labels", type: "raster", source: "labels", paint: { "raster-opacity": 0.9 } },
  ],
};

/** Lagos is the default city, so a tile over it tells us whether the token may fetch tiles at all. */
const PROBE_TILE = "https://api.mapbox.com/v4/mapbox.mapbox-streets-v8/11/1043/987.vector.pbf";

let styleProbe: Promise<string | StyleSpecification> | null = null;

/**
 * Mapbox public tokens can be scoped to a URL allowlist. Such a token still serves the style
 * document but refuses every tile, which leaves the pins floating on an empty canvas. Ask for one
 * tile first and fall back to the keyless basemap when it is refused.
 */
export function resolveMapStyle(): Promise<string | StyleSpecification> {
  if (!MAPBOX_TOKEN) return Promise.resolve(FALLBACK_STYLE);
  styleProbe ??= fetch(`${PROBE_TILE}?access_token=${MAPBOX_TOKEN}`)
    .then((res) => (res.ok ? MAP_STYLE : FALLBACK_STYLE))
    .catch(() => FALLBACK_STYLE);
  return styleProbe;
}
