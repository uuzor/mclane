import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowLeft, Trash2 } from "lucide-react";
import { rehydrateStores, useBookings } from "@/lib/stores";
import { useConvexBookings, type BookingStatus } from "@/lib/convex";
import { MobileNav, usePendingView } from "@/components/mobile-nav";
import { useNavigate } from "@tanstack/react-router";

export const Route = createFileRoute("/bookings")({ component: Bookings });

function Bookings() {
  const navigate = useNavigate();
  const items = useBookings((s) => s.items);
  const remove = useBookings((s) => s.remove);
  const rows = useConvexBookings();
  const live = new Map((rows ?? []).map((r) => [r.id, r]));
  useEffect(() => rehydrateStores(), []);
  return (
    <div className="min-h-dvh bg-bg">
      <div className="mx-auto max-w-2xl px-4 pb-28 pt-[max(16px,env(safe-area-inset-top))]">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate({ to: "/" })} aria-label="Back" className="grid size-11 place-items-center rounded-full border border-line"><ArrowLeft className="size-5" /></button>
          <h1 className="text-2xl font-extrabold tracking-tight">Bookings & quotes</h1>
        </div>
        {items.length === 0 ? (
          <p className="mt-10 rounded-[20px] border border-line px-4 py-12 text-center text-sm text-muted">
            Nothing yet. Reserve an item or request a quote from any shop page.
          </p>
        ) : (
          <ul className="mt-6 space-y-2.5">
            {items.map((b) => (
              <li key={b.id} className="flex items-center gap-3 rounded-[20px] border border-line bg-surface p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {b.qty > 1 ? `${b.qty} × ` : ""}
                    {b.itemName}
                  </p>
                  <Link to="/shop/$id" params={{ id: b.shopId }} className="text-sm text-muted underline-offset-2 hover:underline">{b.shopName}</Link>
                  {b.customerName ? (
                    <p className="mt-0.5 text-xs text-faint">
                      for {b.customerName}
                      {b.contact ? ` · ${b.contact}` : ""}
                    </p>
                  ) : null}
                  {(() => {
                    const row = live.get(b.remoteId ?? "");
                    if (!row?.reply) return null;
                    return (
                      <p className="mt-2 rounded-[12px] bg-teal/10 px-3 py-2 text-xs text-teal">
                        <span className="font-semibold">Shop replied: </span>
                        {row.reply}
                      </p>
                    );
                  })()}
                </div>
                <span className={chipClass(b.kind, live.get(b.remoteId ?? "")?.status)}>
                  {chipLabel(b.kind, live.get(b.remoteId ?? "")?.status)}
                </span>
                <button type="button" onClick={() => remove(b.id)} aria-label="Remove" className="grid size-9 place-items-center rounded-full text-muted"><Trash2 className="size-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <MobileNav
        view="bookings"
        bookings={items.length}
        onSelect={(view) => { usePendingView.getState().setPending(view); navigate({ to: "/" }); }}
        onBookings={() => {}}
      />
    </div>
  );
}

function chipLabel(kind: "reserve" | "quote", status?: BookingStatus) {
  if (status === "confirmed") return "Confirmed";
  if (status === "declined") return "Declined";
  return kind === "quote" ? "Quote" : "Reserved";
}

function chipClass(kind: "reserve" | "quote", status?: BookingStatus) {
  if (status === "confirmed") return "rounded-full bg-teal/15 px-3 py-1 text-xs font-semibold text-teal";
  if (status === "declined") return "rounded-full bg-line px-3 py-1 text-xs font-semibold text-muted";
  return kind === "quote"
    ? "rounded-full bg-teal/15 px-3 py-1 text-xs font-semibold text-teal"
    : "rounded-full bg-brand/20 px-3 py-1 text-xs font-semibold text-brand";
}
