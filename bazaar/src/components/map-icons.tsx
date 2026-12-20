import { renderToStaticMarkup } from "react-dom/server";
import {
  Cake, Croissant, Home, Salad, Shirt, Smartphone, Sparkles, Store, Truck, Warehouse, UtensilsCrossed, ShoppingBasket,
} from "lucide-react";
import { kindById, type CategoryId, type KindId, type Shop } from "@/data/catalog";

const catIcon: Record<CategoryId, typeof Cake> = {
  food: UtensilsCrossed,
  grocery: ShoppingBasket,
  bakery: Croissant,
  fashion: Shirt,
  beauty: Sparkles,
  home: Home,
  electronics: Smartphone,
};
const kindIcon: Partial<Record<KindId, typeof Cake>> = { supplier: Warehouse, distributor: Truck, reseller: Store };

export const iconFor = (shop: Pick<Shop, "kind" | "category">) => kindIcon[shop.kind] ?? catIcon[shop.category] ?? Salad;

export function pinElement(shop: Shop, opts: { deal?: number; open: boolean; active: boolean }) {
  const Icon = iconFor(shop);
  const el = document.createElement("button");
  el.type = "button";
  el.className = `pin${opts.active ? " is-active" : ""}${opts.open ? "" : " is-closed"}`;
  el.style.setProperty("--pin", kindById(shop.kind).color);
  el.setAttribute("aria-label", shop.name);
  el.innerHTML =
    `<span class="pin-tail"></span><span class="pin-body">${renderToStaticMarkup(<Icon strokeWidth={2.2} />)}</span>` +
    (opts.deal ? `<span class="pin-badge">-${opts.deal}%</span>` : "") +
    `<span class="pin-label">${shop.name.replace(/</g, "&lt;")}</span>`;
  return el;
}
