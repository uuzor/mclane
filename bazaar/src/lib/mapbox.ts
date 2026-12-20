// VITE_MAPBOX_TOKEN comes from .env (see .env.example); the map cannot load without it.
export const MAPBOX_TOKEN = String(
  (import.meta.env as Record<string, string | undefined>).VITE_MAPBOX_TOKEN ?? "",
).trim();
export const MAP_STYLE = "mapbox://styles/mapbox/dark-v11";
