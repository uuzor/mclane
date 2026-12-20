export const kinds = [
  { id: "shop", label: "Shops", color: "#7c5cff", blurb: "Walk-in stores" },
  { id: "reseller", label: "Resellers", color: "#2dd4bf", blurb: "Buy from shops, sell on" },
  { id: "supplier", label: "Suppliers", color: "#f59e0b", blurb: "Source stock in bulk" },
  { id: "distributor", label: "Distributors", color: "#ec4899", blurb: "Move goods at scale" },
] as const;
export type KindId = (typeof kinds)[number]["id"];
export const kindById = (id: KindId) => kinds.find((k) => k.id === id) ?? kinds[0];

export const categories = [
  { id: "food", label: "Food", image: "/shops/food.jpg", perishable: true },
  { id: "grocery", label: "Fresh & grocery", image: "/shops/market.jpg", perishable: true },
  { id: "bakery", label: "Bakery", image: "/shops/coffee.jpg", perishable: true },
  { id: "fashion", label: "Fashion", image: "/shops/fashion.jpg", perishable: false },
  { id: "beauty", label: "Beauty", image: "/shops/beauty.jpg", perishable: false },
  { id: "home", label: "Home", image: "/shops/home.jpg", perishable: false },
  { id: "electronics", label: "Electronics", image: "/shops/street.jpg", perishable: false },
] as const;
export type CategoryId = (typeof categories)[number]["id"];
export const categoryById = (id: CategoryId) => categories.find((c) => c.id === id) ?? categories[0];

export const cities = [
  { id: "lagos", name: "Lagos", country: "Nigeria", lat: 6.5, lng: 3.38, zoom: 10.6, currency: "NGN", rate: 1 },
  { id: "abuja", name: "Abuja", country: "Nigeria", lat: 9.06, lng: 7.48, zoom: 11.8, currency: "NGN", rate: 1 },
  { id: "port-harcourt", name: "Port Harcourt", country: "Nigeria", lat: 4.82, lng: 7.03, zoom: 11.6, currency: "NGN", rate: 1 },
  { id: "accra", name: "Accra", country: "Ghana", lat: 5.56, lng: -0.2, zoom: 12.2, currency: "GHS", rate: 0.0095 },
  { id: "nairobi", name: "Nairobi", country: "Kenya", lat: -1.275, lng: 36.83, zoom: 12.4, currency: "KES", rate: 0.085 },
  { id: "london", name: "London", country: "United Kingdom", lat: 51.47, lng: -0.09, zoom: 12, currency: "GBP", rate: 0.00052 },
] as const;
export type CityId = (typeof cities)[number]["id"];
export type City = (typeof cities)[number];
export const cityById = (id: CityId) => cities.find((c) => c.id === id) ?? cities[0];

export type Deal = {
  id: string;
  title: string;
  detail?: string;
  pct: number;
  /** minutes from first load, for seeded deals */
  endsInMin?: number;
  /** absolute epoch ms, for deals posted by users */
  endsAt?: number;
};

export type Shop = {
  id: string;
  name: string;
  kind: KindId;
  category: CategoryId;
  city: CityId;
  neighborhood: string;
  address: string;
  lat: number;
  lng: number;
  rating: number;
  reviews: number;
  hours: { open: number; close: number };
  blurb: string;
  tags: string[];
  deals: Deal[];
  phone?: string;
  photoUrl?: string | null;
  /** Shop photo, or the first item photo when the shop has none. */
  coverUrl?: string | null;
  mine?: boolean;
};

const T0 = typeof Date !== "undefined" ? Date.now() : 0;
export const dealEndsAt = (d: Deal) => d.endsAt ?? T0 + (d.endsInMin ?? 0) * 60000;

const s = (
  id: string, name: string, kind: KindId, category: CategoryId, city: CityId, neighborhood: string,
  address: string, lat: number, lng: number, rating: number, reviews: number, open: number, close: number,
  blurb: string, tags: string[], deals: Deal[] = [],
): Shop => ({ id, name, kind, category, city, neighborhood, address, lat, lng, rating, reviews, hours: { open, close }, blurb, tags, deals });

export const seedShops: Shop[] = [
  s("mama-nkechi", "Mama Nkechi Kitchen", "shop", "food", "lagos", "Victoria Island", "14 Adeola Odeku St, Victoria Island", 6.4281, 3.4219, 4.8, 412, 10, 22,
    "Smoky jollof, peppered goat and a pot that never goes cold.", ["jollof", "party packs", "lunch"],
    [{ id: "d1", title: "Lunch combo", detail: "Jollof, chicken and plantain", pct: 25, endsInMin: 95 }]),
  s("eko-fresh", "Eko Fresh Basket", "shop", "grocery", "lagos", "Yaba", "41 Herbert Macaulay Way, Yaba", 6.5095, 3.3711, 4.6, 233, 7, 20,
    "Morning tomatoes, peppers, fish and eggs. Restocked daily at 6am.", ["tomatoes", "fish", "eggs"],
    [{ id: "d1", title: "Evening clearance", detail: "Greens and tomatoes, last of today's stock", pct: 40, endsInMin: 140 }]),
  s("mile12-hub", "Mile 12 Produce Hub", "supplier", "grocery", "lagos", "Ketu", "Mile 12 Market, Ketu", 6.587, 3.3935, 4.5, 318, 4, 17,
    "Direct from farm trucks. Sold by the basket, bag or truckload.", ["bulk", "farm direct", "trucks"],
    [{ id: "d1", title: "Pepper season price", detail: "Tatashe and scotch bonnet by the bag", pct: 15, endsInMin: 60 * 20 }]),
  s("sugar-crumb", "Sugar Crumb Bakery", "shop", "bakery", "lagos", "Lekki", "22 Admiralty Way, Lekki Phase 1", 6.4474, 3.4738, 4.9, 540, 7, 21,
    "Meat pies, loaves and custom cakes baked in small batches.", ["pies", "cakes", "bread"],
    [{ id: "d1", title: "Buy 5 pies, get 2", detail: "Valid till the tray is empty", pct: 30, endsInMin: 55 }]),
  s("aso-room", "Aso Room", "shop", "fashion", "lagos", "Ikoyi", "8 Bourdillon Rd, Ikoyi", 6.4558, 3.4352, 4.7, 186, 10, 19,
    "Tailored aso-oke and ready-to-wear. Walk-ins welcome, fittings by booking.", ["tailoring", "aso-oke", "fittings"]),
  s("balogun-coop", "Balogun Reseller Co-op", "reseller", "fashion", "lagos", "Lagos Island", "Balogun Market, Lagos Island", 6.455, 3.389, 4.4, 301, 8, 18,
    "Resellers pooling Ankara, lace and ready pieces. Open to new partners.", ["ankara", "lace", "partners"],
    [{ id: "d1", title: "Reseller starter bundle", detail: "20 mixed pieces at wholesale", pct: 18, endsInMin: 60 * 48 }]),
  s("computer-village", "Ikeja Gadget Distributors", "distributor", "electronics", "lagos", "Ikeja", "Computer Village, Ikeja", 6.5965, 3.3421, 4.3, 521, 9, 18,
    "Authorised distribution for phones, power banks and accessories.", ["phones", "accessories", "bulk"]),
  s("apapa-bulk", "Apapa Bulk Foods", "distributor", "grocery", "lagos", "Apapa", "Warehouse 4, Creek Rd, Apapa", 6.448, 3.359, 4.6, 144, 8, 17,
    "Rice, oil, flour and pasta by the pallet. Delivery across Lagos.", ["rice", "oil", "pallets"]),
  s("surulere-glow", "Glow Studio Surulere", "shop", "beauty", "lagos", "Surulere", "3 Adeniran Ogunsanya St, Surulere", 6.501, 3.3508, 4.8, 96, 9, 20,
    "Shea, oils and braiding chairs you can book by the hour.", ["braids", "shea", "booking"]),
  s("homenest", "HomeNest Ajah", "shop", "home", "lagos", "Ajah", "Lekki-Epe Expy, Ajah", 6.4668, 3.5852, 4.5, 77, 9, 19,
    "Mattresses, cookers and kitchen gear with free delivery in Lekki.", ["mattress", "cookers", "delivery"]),

  s("wuse-fresh", "Wuse Market Fresh", "shop", "grocery", "abuja", "Wuse", "Wuse Market, Zone 5", 9.0765, 7.475, 4.5, 190, 7, 19,
    "Vegetables, yams and fresh fish, sorted and priced fairly.", ["yam", "vegetables", "fish"],
    [{ id: "d1", title: "Weekend basket", detail: "Veg + yam + fish bundle", pct: 20, endsInMin: 60 * 5 }]),
  s("garki-suya", "Garki Suya Spot", "shop", "food", "abuja", "Garki", "Area 11, Garki", 9.034, 7.489, 4.9, 612, 16, 23,
    "Night-time suya off the coals. Beef, chicken and ram.", ["suya", "late night"]),
  s("maitama-threads", "Maitama Threads", "reseller", "fashion", "abuja", "Maitama", "Aminu Kano Crescent, Maitama", 9.087, 7.493, 4.6, 88, 10, 19,
    "Curated resale pieces and wholesale lots for boutique owners.", ["boutique", "wholesale lots"]),

  s("rumuola-fish", "Rumuola Fish Market", "supplier", "grocery", "port-harcourt", "Rumuola", "Rumuola Rd", 4.833, 7.013, 4.4, 160, 5, 16,
    "Fresh and smoked fish, crayfish and periwinkle. Bulk and retail.", ["fish", "crayfish", "bulk"],
    [{ id: "d1", title: "Smoked catfish lot", detail: "10kg and above", pct: 12, endsInMin: 60 * 8 }]),
  s("gra-pastries", "GRA Pastries", "shop", "bakery", "port-harcourt", "GRA Phase 2", "Tombia Ext, GRA", 4.811, 7.01, 4.7, 130, 7, 20,
    "Cakes, small chops and freshly baked bread.", ["small chops", "cakes"],
    [{ id: "d1", title: "Small chops tray", detail: "Order by 4pm for same-day", pct: 20, endsInMin: 180 }]),
  s("trans-amadi", "Trans-Amadi Home Distributors", "distributor", "home", "port-harcourt", "Trans-Amadi", "Industrial Layout, Trans-Amadi", 4.804, 7.051, 4.3, 54, 8, 17,
    "Distributor of cookers, fans and kitchenware for retailers.", ["retailers", "kitchenware"]),

  s("makola-fabrics", "Makola Fabric Resellers", "reseller", "fashion", "accra", "Makola", "Makola Market", 5.546, -0.21, 4.5, 270, 7, 18,
    "Kente, wax print and Ankara cut by the yard and sold by the bale.", ["kente", "wax print", "bales"]),
  s("osu-waakye", "Osu Waakye Spot", "shop", "food", "accra", "Osu", "Oxford St, Osu", 5.556, -0.182, 4.8, 350, 6, 15,
    "Waakye with all the trimmings, served until the pot is empty.", ["waakye", "breakfast"],
    [{ id: "d1", title: "Breakfast special", detail: "Waakye + egg + fish", pct: 15, endsInMin: 75 }]),
  s("kaneshie-wholesale", "Kaneshie Wholesale", "distributor", "grocery", "accra", "Kaneshie", "Kaneshie Market Rd", 5.57, -0.235, 4.4, 99, 7, 18,
    "Rice, tomato paste and cooking oil for shops and caterers.", ["wholesale", "caterers"]),

  s("gikomba-thrift", "Gikomba Thrift Collective", "reseller", "fashion", "nairobi", "Gikomba", "Gikomba Market", -1.284, 36.846, 4.4, 210, 7, 18,
    "Bale-to-rail thrift. Resellers welcome, restocked weekly.", ["thrift", "bales"]),
  s("westlands-bake", "Westlands Bakehouse", "shop", "bakery", "nairobi", "Westlands", "Woodvale Grove, Westlands", -1.268, 36.811, 4.7, 165, 6, 20,
    "Sourdough, mandazi and croissants out of the oven by 7am.", ["sourdough", "mandazi"],
    [{ id: "d1", title: "Last-batch discount", detail: "After 6pm, all loaves", pct: 35, endsInMin: 210 }]),

  s("peckham-foods", "Peckham African Foods", "shop", "grocery", "london", "Peckham", "Rye Lane, Peckham", 51.474, -0.069, 4.6, 305, 8, 20,
    "Yam, garri, palm oil, stockfish and fresh peppers.", ["african grocery", "yam"],
    [{ id: "d1", title: "Fresh pepper Friday", detail: "Scotch bonnet and tatashe", pct: 20, endsInMin: 300 }]),
  s("brixton-textile", "Brixton Textile Supply", "supplier", "fashion", "london", "Brixton", "Electric Ave, Brixton", 51.4613, -0.1156, 4.5, 120, 9, 18,
    "Wax print, lace and Ankara for designers and resellers.", ["wax print", "wholesale"]),
];

export const formatMoney = (city: CityId, amount: number) => {
  const c = cityById(city);
  const digits = c.currency === "GBP" ? 2 : 0;
  return new Intl.NumberFormat("en", { style: "currency", currency: c.currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(amount);
};

export type Item = {
  id: string;
  name: string;
  note: string;
  price: number;
  stock: number;
  bookable: boolean;
  /** B2B shops only */
  moq?: number;
  wholesale?: number;
};

const templates: Record<CategoryId, [string, string, number, boolean][]> = {
  food: [["Jollof & chicken", "Full plate", 3500, true], ["Suya platter", "Beef, onions, yaji", 4500, true], ["Pepper soup", "Goat or fish", 3000, true], ["Party pack (10)", "Order a day ahead", 32000, true], ["Zobo bottle", "Chilled", 800, false]],
  grocery: [["Tomato basket", "Picked this morning", 6000, true], ["Rice, 50kg", "Parboiled, long grain", 78000, true], ["Fresh fish, per kg", "Catfish or tilapia", 5500, true], ["Egg crate", "30 eggs", 4800, true], ["Plantain bunch", "Ripe or unripe", 3500, false]],
  bakery: [["Meat pie", "Baked at 6am", 900, false], ["Bread loaf", "Soft sliced", 1800, false], ["Custom cake", "Order 48h ahead", 25000, true], ["Small chops tray", "30 pieces", 18000, true]],
  fashion: [["Ankara set", "Two-piece, made to fit", 28000, true], ["Tailoring", "Suit or agbada, 7 days", 45000, true], ["Ready dress", "From the current rail", 22000, false], ["Aso-oke length", "Sold by the set", 35000, false]],
  beauty: [["Shea butter jar", "Raw, unscented", 4500, false], ["Braiding session", "Book a chair", 25000, true], ["Hair oil blend", "Counter-mixed", 3000, false], ["Facial", "60 minutes", 18000, true]],
  home: [["Foam mattress", "6x6, 10 inch", 85000, true], ["Gas cooker", "4 burner", 120000, true], ["Blender", "1.5L, 2 year warranty", 45000, false], ["Bedsheet set", "Queen, cotton", 18000, false]],
  electronics: [["Power bank 20k", "Fast charge", 15000, false], ["Wireless earbuds", "12 month warranty", 12000, false], ["Phone case", "Most models", 3000, false], ["Solar inverter 1kVA", "Install optional", 220000, true]],
};

const hash = (str: string) => [...str].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);

export function itemsFor(shop: Shop): Item[] {
  const c = cityById(shop.city);
  const b2b = shop.kind === "supplier" || shop.kind === "distributor" || shop.kind === "reseller";
  return templates[shop.category].map(([name, note, base, bookable], i) => {
    const h = hash(shop.id + name);
    const raw = base * c.rate * (0.9 + (h % 21) / 100);
    const step = c.currency === "GBP" ? 0.05 : raw > 500 ? 50 : raw > 50 ? 5 : 1;
    const price = Math.round(raw / step) * step;
    const item: Item = { id: `${shop.id}-${i}`, name, note, price: Math.max(price, 1), stock: 2 + (h % 38), bookable };
    if (b2b) {
      item.moq = [5, 10, 20, 50][h % 4];
      item.wholesale = Math.max(1, Math.round(item.price * 0.88));
    }
    return item;
  });
}

export const activeDeals = (shop: Shop, now: number) => shop.deals.filter((d) => dealEndsAt(d) > now);
export const bestDeal = (shop: Shop, now: number) => activeDeals(shop, now).sort((a, b) => b.pct - a.pct)[0];

export function formatCountdown(ms: number) {
  if (ms <= 0) return "Ended";
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${m}m left`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m left`;
  return `${Math.floor(h / 24)}d left`;
}
