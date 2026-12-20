export const naira = (value: number) => `₦${Math.round(value).toLocaleString("en-NG")}`;

/** Compact money for KPI tiles: ₦1.2m, ₦48k. */
export function nairaShort(value: number) {
  if (value >= 1_000_000) return `₦${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}m`;
  if (value >= 10_000) return `₦${Math.round(value / 1000)}k`;
  return naira(value);
}

export function relativeTime(at: number, now = Date.now()) {
  const diff = Math.max(0, now - at);
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function dayLabel(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function clock(at: number) {
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function shortDate(at: number) {
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function percent(part: number, whole: number) {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}

/** Phone numbers come as "0803 123 4567" or "+2348031234567"; wa.me wants digits. */
export function waLink(contact: string) {
  const digits = contact.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const withCountry = digits.startsWith("0")
    ? `234${digits.slice(1)}`
    : digits.startsWith("234")
      ? digits
      : digits.length === 10 && /^[789]/.test(digits)
        ? `234${digits}`
        : digits;
  return `https://wa.me/${withCountry}`;
}
