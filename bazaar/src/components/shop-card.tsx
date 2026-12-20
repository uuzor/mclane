import { Bookmark, Star } from "lucide-react";
import { bestDeal, categoryById, formatCountdown, dealEndsAt, kindById, type Shop } from "@/data/catalog";
import { formatDistance, formatHours, isOpen } from "@/lib/geo";
import { cn } from "@/lib/cn";
import { iconFor } from "./map-icons";

export function ShopCard({
  shop, distanceKm, now, saved, active, onOpen, onToggleSave,
}: {
  shop: Shop; distanceKm?: number; now: number | null; saved: boolean; active?: boolean; onOpen: () => void; onToggleSave: () => void;
}) {
  const cat = categoryById(shop.category);
  const kind = kindById(shop.kind);
  const Icon = iconFor(shop);
  const open = now ? isOpen(shop.hours, new Date(now)) : null;
  const deal = now ? bestDeal(shop, now) : undefined;
  return (
    <article
      id={`shop-${shop.id}`}
      className={cn("flex items-center gap-3 rounded-[20px] border p-2.5 transition-colors", active ? "grad-border bg-surface" : "border-line bg-surface hover:border-line-strong")}
    >
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <div className="relative size-16 shrink-0">
          <img src={shop.coverUrl || cat.image} alt="" className="size-16 rounded-2xl object-cover" />
          <span className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-lg border-2 border-surface text-white" style={{ background: kind.color }}>
            <Icon className="size-3.5" strokeWidth={2.4} />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-[15px] font-semibold">{shop.name}</h3>
            {shop.reviews > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-[13px] tabular-nums text-muted">
                <Star className="size-3.5 fill-orange text-orange" />
                {shop.rating.toFixed(1)}
              </span>
            ) : (
              <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold text-teal">
                New
              </span>
            )}
          </div>
          <p className="truncate text-[13px] text-muted">
            {kind.label.replace(/s$/, "")} · {cat.label}
            {distanceKm !== undefined ? ` · ${formatDistance(distanceKm)}` : ""}
          </p>
          <div className="mt-1 flex min-w-0 items-center gap-2 text-xs">
            {open !== null && (
              <span className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap", open ? "text-green" : "text-faint")}>
                <span className={cn("size-1.5 rounded-full", open ? "bg-green" : "bg-faint")} />
                {open ? "Open" : "Closed"} · {formatHours(shop.hours.open, shop.hours.close)}
              </span>
            )}
            {deal && now && (
              <span className="inline-flex min-w-0 items-center gap-1 truncate rounded-full bg-orange/15 px-2 py-0.5 font-semibold whitespace-nowrap text-orange">
                -{deal.pct}% · {formatCountdown(dealEndsAt(deal) - now)}
              </span>
            )}
          </div>
        </div>
      </button>
      <button
        type="button"
        onClick={onToggleSave}
        aria-pressed={saved}
        aria-label={saved ? `Unsave ${shop.name}` : `Save ${shop.name}`}
        className={cn("grid size-10 shrink-0 place-items-center rounded-full border", saved ? "border-brand text-brand" : "border-line text-muted")}
      >
        <Bookmark className={cn("size-4", saved && "fill-brand")} />
      </button>
    </article>
  );
}
