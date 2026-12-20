/**
 * Registration script and answer parsing. Pure functions so the interview can be
 * unit-tested without WhatsApp or an LLM.
 */

export const STEPS = [
  "consent",
  "name",
  "kind",
  "category",
  "place",
  "hours",
  "offer",
  "photos",
  "video",
  "confirm",
];

export const KINDS = ["shop", "reseller", "supplier", "distributor"];
export const CATEGORIES = [
  "food",
  "grocery",
  "bakery",
  "fashion",
  "beauty",
  "home",
  "electronics",
];

export const QUESTIONS = {
  consent:
    "Hi! I'm the Bazaar shop assistant 🛍️\n\nI can put your shop on the map in about three minutes: name, where you are, what you sell, 2–3 photos and a short video. Everything stays editable.\n\nReply YES to start.",
  name: "What's your shop called?",
  kind: "Which best describes you?\n1. Shop\n2. Reseller\n3. Supplier\n4. Distributor",
  category:
    "What do you mainly sell?\n1. Food\n2. Fresh & grocery\n3. Bakery\n4. Fashion\n5. Beauty\n6. Home\n7. Electronics",
  place:
    "Where is the shop? Share a location pin 📍, or type the address and area — for example \"12 Commercial Ave, Yaba, Lagos\".",
  hours: "What time do you open and close? For example \"8am to 7pm\".",
  offer:
    "What do you sell, and for how much? Type it, send a voice note, or send a photo of your price list.",
  photos: "Send 2 or 3 photos of the shop — the front, the shelves, whatever shows what you sell.",
  video:
    "Last step: send a 15–30 second video walking around the shop. Reply SKIP if you'd rather not.",
  confirm: "Thanks! Reply PUBLISH to submit for review, or EDIT to change something.",
};

const KIND_WORDS = {
  shop: ["1", "shop", "store", "stall", "kiosk", "supermarket"],
  reseller: ["2", "reseller", "resell", "retailer"],
  supplier: ["3", "supplier", "supply", "wholesale", "wholesaler"],
  distributor: ["4", "distributor", "distribution", "distro"],
};

const CATEGORY_WORDS = {
  food: ["1", "food", "restaurant", "kitchen", "eatery", "cooked", "meal", "bukka"],
  grocery: ["2", "grocery", "groceries", "fresh", "produce", "market", "vegetable", "provisions"],
  bakery: ["3", "bakery", "bread", "cake", "pastry", "pastries"],
  fashion: ["4", "fashion", "clothes", "clothing", "boutique", "shoes", "bags", "tailor"],
  beauty: ["5", "beauty", "salon", "cosmetics", "makeup", "skincare", "hair"],
  home: ["6", "home", "furniture", "kitchenware", "household", "decor"],
  electronics: ["7", "electronics", "phone", "phones", "gadget", "gadgets", "laptop", "accessories"],
};

const CITIES = ["lagos", "abuja", "port harcourt", "accra", "nairobi", "london"];

function normalise(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.,:/-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseConsent(text) {
  const t = normalise(text);
  return /^(y|yes|yeah|yep|ok|okay|start|go|sure|let'?s go)\b/.test(t);
}

export function parseKind(text) {
  const t = normalise(text);
  for (const [kind, words] of Object.entries(KIND_WORDS)) {
    if (words.some((w) => t === w || t.includes(w))) return kind;
  }
  return null;
}

export function parseCategory(text) {
  const t = normalise(text);
  for (const [category, words] of Object.entries(CATEGORY_WORDS)) {
    if (words.some((w) => t === w || t.includes(w))) return category;
  }
  return null;
}

/** "8am to 7pm" → { open: 8, close: 19, label: "8am–7pm" } */
export function parseHours(text) {
  const t = normalise(text).replace(/\./g, ":");
  const times = [...t.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/g)]
    .map((m) => {
      let hour = Number(m[1]);
      const meridiem = m[3];
      if (meridiem === "pm" && hour < 12) hour += 12;
      if (meridiem === "am" && hour === 12) hour = 0;
      return hour;
    })
    .filter((hour) => Number.isFinite(hour) && hour >= 0 && hour <= 24);

  if (/24\s*(hours|hrs)|always open|round the clock/.test(t)) {
    return { open: 0, close: 24, label: "24 hours" };
  }
  if (times.length < 2) return null;
  const [open, close] = times;
  if (open === close) return null;
  const fmt = (h) => {
    const suffix = h >= 12 ? "pm" : "am";
    const base = h % 12 === 0 ? 12 : h % 12;
    return `${base}${suffix}`;
  };
  return { open, close, label: `${fmt(open)}–${fmt(close)}` };
}

/** "12 Commercial Ave, Yaba, Lagos" → { address, neighborhood, city } */
export function parsePlace(text, coords) {
  const raw = String(text ?? "").trim();
  const t = normalise(raw);
  const city = CITIES.find((c) => t.includes(c)) ?? "lagos";
  const parts = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const neighborhood = parts.length > 1 ? parts[parts.length - 2] : parts[0] ?? "";
  return {
    address: raw || (coords ? `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}` : ""),
    neighborhood: neighborhood.slice(0, 60),
    city,
  };
}

const PRICE_RE = /(\d[\d,.]*)\s*(?:naira|ngn|₦|k\b)?/i;

/** Pulls "name — price" pairs out of free text or a dictated list. */
export function parseItems(text) {
  const lines = String(text ?? "")
    .split(/[\n;•]|,(?=\s*\p{L})/u)
    .map((line) => line.trim())
    .filter(Boolean);

  const items = [];
  for (const line of lines) {
    const match = line.match(PRICE_RE);
    if (!match) continue;
    const rawPrice = Number(match[1].replace(/,/g, ""));
    if (!Number.isFinite(rawPrice) || rawPrice <= 0) continue;
    const name = line
      .slice(0, match.index)
      .trim()
      .replace(/[-–—:=]+$/, "")
      .replace(/^(and|plus|also)\s+/i, "")
      .trim();
    if (!name || name.length > 60) continue;
    items.push({ name, price: rawPrice, unit: /(?:^|\s)per\s+(\w+)/i.exec(line)?.[1] });
  }
  return items;
}

export function parseConfirm(text) {
  const t = normalise(text);
  if (/^(publish|go live|live|yes|y|ok|okay|done|confirm)\b/.test(t)) return "publish";
  if (/^(edit|change|fix|no|n)\b/.test(t)) return "edit";
  return null;
}

export function nextStep(step) {
  const index = STEPS.indexOf(step);
  if (index < 0) return STEPS[0];
  return STEPS[Math.min(index + 1, STEPS.length - 1)];
}

export function summary(answers, itemCount) {
  const lines = [
    `*${answers.name ?? "Your shop"}*`,
    `${answers.kind ?? "shop"} · ${answers.category ?? "general"}`,
    `${answers.place?.address ?? "address pending"}`,
    answers.hours?.label ? `Open ${answers.hours.label}` : "Hours not set",
  ];
  if (itemCount > 0) lines.push(`${itemCount} item${itemCount === 1 ? "" : "s"} in your catalog`);
  return lines.join("\n");
}
