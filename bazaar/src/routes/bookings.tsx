import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { rehydrateStores, useBookings } from "@/lib/stores";
import {
  acceptQuote,
  addReview,
  cancelBooking,
  claimBuyerDevice,
  syncBookingRemove,
  useConvexBookings,
  useMyReviews,
  type BookingRow,
  type BookingStatus,
} from "@/lib/convex";
import { naira, relativeTime } from "@/lib/seller/format";
import { cn } from "@/lib/cn";
import { MobileNav, usePendingView } from "@/components/mobile-nav";
import { useMedia } from "@/lib/hooks";

export const Route = createFileRoute("/bookings")({ component: Bookings });

const statusChip: Record<BookingStatus, string> = {
  pending: "bg-brand/20 text-brand",
  confirmed: "bg-teal/15 text-teal",
  declined: "bg-line text-muted",
  completed: "bg-emerald-500/15 text-emerald-400",
  cancelled: "bg-line text-faint",
  expired: "bg-line text-faint",
};

const statusLabel: Record<BookingStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  declined: "Declined",
  completed: "Picked up",
  cancelled: "Cancelled",
  expired: "Expired",
};

function Bookings() {
  const navigate = useNavigate();
  const items = useBookings((s) => s.items);
  const remove = useBookings((s) => s.remove);
  const rows = useConvexBookings();
  const reviews = useMyReviews();
  const [reviewFor, setReviewFor] = useState<{ bookingId: string; shopName: string } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const desktop = useMedia("(min-width: 1024px)");

  useEffect(() => {
    rehydrateStores();
    // A signed-in buyer keeps the requests they made on this browser.
    claimBuyerDevice();
  }, []);

  const live = useMemo(() => new Map((rows ?? []).map((row) => [row.id, row])), [rows]);
  const reviewed = useMemo(
    () => new Set((reviews ?? []).map((review) => review.bookingId)),
    [reviews],
  );

  return (
    <div className="min-h-dvh bg-bg">
      <div className="mx-auto max-w-2xl px-4 pb-28 pt-[max(16px,env(safe-area-inset-top))] lg:max-w-5xl lg:pt-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate({ to: "/" })}
            aria-label="Back"
            className="grid size-11 place-items-center rounded-full border border-line"
          >
            <ArrowLeft className="size-5" />
          </button>
          <h1 className="text-2xl font-extrabold tracking-tight">Bookings & quotes</h1>
        </div>

        {items.length === 0 ? (
          <p className="mt-10 rounded-[20px] border border-line px-4 py-12 text-center text-sm text-muted">
            Nothing yet. Reserve an item or request a quote from any shop page.
          </p>
        ) : desktop ? (
          <div className="mt-6 grid grid-cols-[340px_minmax(0,1fr)] items-start gap-5">
            <ul className="space-y-1.5">
              {items.map((booking) => (
                <BookingRow
                  key={booking.id}
                  local={booking}
                  live={live.get(booking.remoteId ?? "")}
                  active={(selected ?? items[0]?.id) === booking.id}
                  onSelect={() => setSelected(booking.id)}
                />
              ))}
            </ul>
            {(() => {
              const booking = items.find((item) => item.id === (selected ?? items[0]?.id));
              if (!booking) return null;
              return (
                <div className="sticky top-6 rounded-[24px] border border-line bg-surface p-5">
                  <BookingDetail
                    local={booking}
                    live={live.get(booking.remoteId ?? "")}
                    reviewed={reviewed.has(booking.remoteId ?? "")}
                    onReview={() =>
                      setReviewFor({
                        bookingId: booking.remoteId ?? "",
                        shopName: booking.shopName,
                      })
                    }
                    onForget={() => {
                      remove(booking.id);
                      setSelected(null);
                    }}
                  />
                </div>
              );
            })()}
          </div>
        ) : (
          <ul className="mt-6 space-y-2.5">
            {items.map((booking) => (
              <li key={booking.id} className="rounded-[20px] border border-line bg-surface p-4">
                <BookingDetail
                  local={booking}
                  live={live.get(booking.remoteId ?? "")}
                  reviewed={reviewed.has(booking.remoteId ?? "")}
                  onReview={() =>
                    setReviewFor({ bookingId: booking.remoteId ?? "", shopName: booking.shopName })
                  }
                  onForget={() => remove(booking.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {reviewFor ? (
        <ReviewSheet
          bookingId={reviewFor.bookingId}
          shopName={reviewFor.shopName}
          onClose={() => setReviewFor(null)}
        />
      ) : null}

      <MobileNav
        view="bookings"
        bookings={items.length}
        onSelect={(view) => {
          usePendingView.getState().setPending(view);
          navigate({ to: "/" });
        }}
        onBookings={() => {}}
      />
    </div>
  );
}

type LocalBooking = ReturnType<typeof useBookings.getState>["items"][number];

function BookingDetail({
  local,
  live,
  reviewed,
  onReview,
  onForget,
}: {
  local: LocalBooking;
  live: BookingRow | undefined;
  reviewed: boolean;
  onReview: () => void;
  onForget: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const status: BookingStatus = live?.status ?? "pending";
  const open = status === "pending" || status === "confirmed";
  const canReview =
    Boolean(live?.id) && (status === "confirmed" || status === "completed") && !reviewed;

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await action();
      toast.success(message);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {local.qty > 1 ? `${local.qty} × ` : ""}
            {local.itemName}
          </p>
          <Link
            to="/shop/$id"
            params={{ id: local.shopId }}
            className="text-sm text-muted underline-offset-2 hover:underline"
          >
            {local.shopName}
          </Link>
          <p className="mt-0.5 text-xs text-faint">
            {local.kind === "quote" ? "Quote request" : "Reservation"}
            {local.customerName ? ` for ${local.customerName}` : ""}
            {live ? ` · ${relativeTime(live.at)}` : ""}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-3 py-1 text-xs font-semibold",
            statusChip[status],
          )}
        >
          {statusLabel[status]}
        </span>
      </div>

      {live?.quoteAmount ? (
        <div className="mt-3 rounded-[14px] border border-brand/30 bg-brand/5 px-3 py-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand">Quote</p>
          <p className="mt-0.5 text-lg font-extrabold tabular-nums">{naira(live.quoteAmount)}</p>
          {live.quoteNote ? <p className="text-xs text-muted">{live.quoteNote}</p> : null}
          {status === "pending" ? (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => acceptQuote(live.id), "Quote accepted")}
                className="h-9 rounded-full bg-fg px-3.5 text-xs font-semibold text-bg disabled:opacity-60"
              >
                Accept quote
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => cancelBooking(live.id), "Quote declined")}
                className="h-9 rounded-full border border-line px-3.5 text-xs font-semibold text-muted disabled:opacity-60"
              >
                Decline
              </button>
            </div>
          ) : (
            <p className="mt-1 text-xs font-semibold text-teal">
              {status === "confirmed" || status === "completed"
                ? `Price locked at ${naira(live.quoteAmount)}`
                : ""}
            </p>
          )}
        </div>
      ) : null}

      {/* The same text the shop sent on WhatsApp, so the buyer reads it here too. */}
      {live?.messages.length ? (
        <ul className="mt-2 space-y-1.5">
          {live.messages.map((message) => (
            <li
              key={message.id}
              className="rounded-[12px] bg-teal/10 px-3 py-2 text-xs text-teal"
            >
              <p className="whitespace-pre-line">{message.body}</p>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-teal/70">
                WhatsApp · {message.sentAt ? relativeTime(message.sentAt) : "sending"}
              </p>
            </li>
          ))}
        </ul>
      ) : live?.reply ? (
        <p className="mt-2 rounded-[12px] bg-teal/10 px-3 py-2 text-xs text-teal">
          <span className="font-semibold">Shop replied: </span>
          {live.reply}
        </p>
      ) : null}

      {live?.unitPrice && live.dealPct !== null ? (
        <p className="mt-2 flex flex-wrap items-baseline gap-1.5 rounded-[12px] border border-teal/30 bg-teal/5 px-3 py-2 text-xs">
          <span className="font-semibold text-teal">Deal price {naira(live.unitPrice)}</span>
          {live.listPrice ? (
            <span className="text-faint line-through tabular-nums">{naira(live.listPrice)}</span>
          ) : null}
          <span className="text-muted">−{live.dealPct}% · {live.qty > 1 ? `${live.qty} units` : "held for this request"}</span>
        </p>
      ) : null}

      {live?.declineReason ? (
        <p className="mt-2 rounded-[12px] bg-line px-3 py-2 text-xs text-muted">
          <span className="font-semibold">Reason: </span>
          {live.declineReason}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {open && !(status === "pending" && live?.quoteAmount) ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => cancelBooking(live?.id ?? ""), "Request cancelled")}
            className="h-9 rounded-full border border-line px-3.5 text-xs font-semibold text-muted disabled:opacity-60"
          >
            Cancel request
          </button>
        ) : null}
        {canReview ? (
          <button
            type="button"
            onClick={onReview}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-fg px-3.5 text-xs font-semibold text-bg"
          >
            <Star className="size-3.5" /> Leave a review
          </button>
        ) : null}
        {reviewed ? <span className="text-xs font-medium text-teal">Reviewed</span> : null}
        {!open ? (
          <button
            type="button"
            onClick={() => {
              syncBookingRemove(local.remoteId ?? "");
              onForget();
            }}
            aria-label="Remove"
            className="grid size-9 place-items-center rounded-full text-muted"
          >
            <Trash2 className="size-4" />
          </button>
        ) : null}
      </div>
    </>
  );
}

/** One line per request in the desktop column; the detail sits beside it. */
function BookingRow({
  local,
  live,
  active,
  onSelect,
}: {
  local: LocalBooking;
  live: BookingRow | undefined;
  active: boolean;
  onSelect: () => void;
}) {
  const status: BookingStatus = live?.status ?? "pending";
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={active}
        className={cn(
          "w-full rounded-[16px] border p-3 text-left transition-colors",
          active ? "grad-border bg-surface" : "border-line bg-surface hover:border-line-strong",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate text-[13px] font-semibold">
            {local.qty > 1 ? `${local.qty} × ` : ""}
            {local.itemName}
          </p>
          <span
            className={cn(
              "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
              statusChip[status],
            )}
          >
            {statusLabel[status]}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[12px] text-muted">
          {local.shopName}
          {live ? ` · ${relativeTime(live.at)}` : ""}
        </p>
      </button>
    </li>
  );
}

function ReviewSheet({
  bookingId,
  shopName,
  onClose,
}: {
  bookingId: string;
  shopName: string;
  onClose: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (rating < 1) {
      toast.error("Pick a star rating");
      return;
    }
    setBusy(true);
    try {
      await addReview({ bookingId, rating, text: text.trim() || undefined });
      toast.success("Thanks — your review is live");
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-[24px] border border-line bg-bg p-5 sm:rounded-[24px]">
        <p className="text-lg font-extrabold tracking-tight">Review {shopName}</p>
        <p className="mt-0.5 text-xs text-muted">
          Only buyers with a confirmed booking can review. One review per booking.
        </p>

        <div className="mt-4 flex gap-1.5" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value} star${value === 1 ? "" : "s"}`}
              onClick={() => setRating(value)}
              className="grid size-11 place-items-center rounded-full border border-line"
            >
              <Star
                className={cn("size-5", value <= rating ? "fill-orange text-orange" : "text-faint")}
              />
            </button>
          ))}
        </div>

        <textarea
          value={text}
          onChange={(event) => setText(event.target.value.slice(0, 500))}
          rows={3}
          placeholder="What was the stock, price and pickup like?"
          aria-label="Review text"
          className="mt-3 w-full rounded-[14px] border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
        />

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-11 flex-1 rounded-full border border-line text-sm font-semibold text-muted"
          >
            Not now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit()}
            className="h-11 flex-1 rounded-full bg-fg text-sm font-semibold text-bg disabled:opacity-60"
          >
            Post review
          </button>
        </div>
      </div>
    </div>
  );
}
