export type Point = { lat: number; lng: number };

export function distanceKm(a: Point, b: Point) {
  const r = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function formatDistance(km: number) {
  if (!Number.isFinite(km)) return "";
  if (km < 1) return `${Math.max(1, Math.round(km * 1000))} m`;
  return `${km.toFixed(km < 10 ? 1 : 0)} km`;
}

export function formatHours(open: number, close: number) {
  const fmt = (value: number) => {
    const h = ((value % 24) + 24) % 24;
    const suffix = h >= 12 ? "p" : "a";
    const hour = h % 12 || 12;
    return `${hour}${suffix}`;
  };
  return `${fmt(open)} – ${fmt(close)}`;
}

export function isOpen(hours: { open: number; close: number }, now: Date) {
  const h = now.getHours() + now.getMinutes() / 60;
  const { open, close } = hours;
  if (close === open) return true;
  if (close > open) return h >= open && h < close;
  return h >= open || h < close;
}
