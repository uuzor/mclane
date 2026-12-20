import { Bookmark, CalendarCheck, Compass, Flame, Map as MapIcon } from "lucide-react";
import { create } from "zustand";
import { cn } from "@/lib/cn";

export type MobileView = "explore" | "deals" | "map" | "saved";

/** Hand-off for tab taps made on another route (e.g. /bookings). */
export const usePendingView = create<{ pending: MobileView | null; setPending: (v: MobileView | null) => void }>(
  (set) => ({ pending: null, setPending: (pending) => set({ pending }) }),
);

/** Height the fixed bar takes out of the viewport, safe-area included. */
export const MOBILE_NAV_HEIGHT = 92;

export function MobileNav({
  view,
  bookings,
  onSelect,
  onBookings,
}: {
  view: MobileView | "bookings";
  bookings: number;
  onSelect: (view: MobileView) => void;
  onBookings: () => void;
}) {
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="flex h-[72px] items-stretch border-t border-line bg-bg px-1 pt-1">
        <Tab active={view === "explore"} label="Explore" icon={<Compass className="size-5" />} onClick={() => onSelect("explore")} />
        <Tab active={view === "deals"} label="Deals" icon={<Flame className="size-5" />} onClick={() => onSelect("deals")} />
        <Tab
          active={view === "map"}
          emphasis
          label="Map"
          icon={<MapIcon className="size-4" />}
          onClick={() => onSelect("map")}
        />
        <Tab active={view === "saved"} label="Saved" icon={<Bookmark className="size-5" />} onClick={() => onSelect("saved")} />
        <Tab
          active={view === "bookings"}
          label="Bookings"
          icon={<CalendarCheck className="size-5" />}
          badge={bookings}
          onClick={onBookings}
        />
      </div>
    </nav>
  );
}

function Tab({
  active,
  emphasis,
  label,
  icon,
  onClick,
  badge,
}: {
  active: boolean;
  emphasis?: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex flex-1 flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium transition-colors",
        active ? "text-fg" : "text-muted",
      )}
    >
      <span className={cn("absolute inset-x-4 top-0 h-0.5 rounded-full", active ? "bg-fg" : "bg-transparent")} />
      <span
        className={cn(
          "relative grid place-items-center",
          emphasis && "size-7 rounded-full",
          emphasis && (active ? "bg-gradient-to-br from-pink to-orange text-white" : "bg-surface-2 text-fg"),
        )}
      >
        {icon}
        {badge ? (
          <span className="absolute -right-2 -top-1.5 grid size-4 place-items-center rounded-full bg-pink text-[9px] font-bold text-white">
            {badge}
          </span>
        ) : null}
      </span>
      {label}
    </button>
  );
}
