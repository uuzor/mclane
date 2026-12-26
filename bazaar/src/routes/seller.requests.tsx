import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Inbox, MessageCircle, PackageCheck, Send, Tag, X } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeading, Stat } from "@/components/seller/ui";
import { cn } from "@/lib/cn";
import { naira, relativeTime, waLink } from "@/lib/seller/format";
import { useSeller } from "@/lib/seller/provider";
import { useSellerMutations } from "@/lib/convex/hooks";
import type { SellerRequest, SellerShop } from "@/lib/seller/types";

type DeliveryMessage = SellerRequest["messages"][number];

export const Route = createFileRoute("/seller/requests")({
  head: () => ({
    meta: [{ title: "Requests · Bazaar Seller" }],
  }),
  component: RequestsPage,
});

type Tab = "pending" | "quotes" | "confirmed" | "completed" | "declined" | "all";

const tabs: Tab[] = ["pending", "quotes", "confirmed", "completed", "declined", "all"];

const field =
  "h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm outline-none placeholder:text-faint focus:border-brand";

function RequestsPage() {
  const { shops } = useSeller();
  const [tab, setTab] = useState<Tab>("pending");
  const [shopFilter, setShopFilter] = useState("all");

  const all = useMemo(
    () =>
      shops
        .flatMap((shop) => shop.requests.map((request) => ({ request, shop })))
        .sort((a, b) => b.request.at - a.request.at),
    [shops],
  );

  const counts: Record<Tab, number> = {
    pending: all.filter(({ request }) => request.status === "pending").length,
    quotes: all.filter(
      ({ request }) => request.status === "pending" && request.quoteAmount !== null,
    ).length,
    confirmed: all.filter(({ request }) => request.status === "confirmed").length,
    completed: all.filter(({ request }) => request.status === "completed").length,
    declined: all.filter(({ request }) => request.status === "declined").length,
    all: all.length,
  };

  const visible = all.filter(({ request, shop }) => {
    const matchesShop = shopFilter === "all" || shop.id === shopFilter;
    if (!matchesShop) return false;
    if (tab === "all") return true;
    if (tab === "quotes") return request.status === "pending" && request.quoteAmount !== null;
    return request.status === tab;
  });

  return (
    <div className="space-y-5">
      <PageHeading
        title="Requests"
        subtitle="Reservations and quote requests from your shop page. Confirm, quote, or decline."
        actions={
          shops.length > 1 ? (
            <select
              aria-label="Filter by shop"
              value={shopFilter}
              onChange={(event) => setShopFilter(event.target.value)}
              className="h-10 rounded-full border border-line bg-surface px-3.5 text-sm font-medium outline-none focus:border-brand"
            >
              <option value="all">All shops</option>
              {shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name}
                </option>
              ))}
            </select>
          ) : null
        }
      />

      <div className="grid grid-cols-3 gap-2.5">
        <Stat
          label="Waiting"
          value={counts.pending}
          tone={counts.pending ? "brand" : "plain"}
          hint={counts.pending ? "answer these first" : "all answered"}
          icon={Inbox}
        />
        <Stat label="Confirmed" value={counts.confirmed} tone="green" hint="ready for pickup" />
        <Stat label="Picked up" value={counts.completed} hint="closed, reviewable" />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {tabs.map((entry) => (
          <button
            key={entry}
            type="button"
            onClick={() => setTab(entry)}
            className={cn(
              "h-9 rounded-full border px-3.5 text-xs font-semibold capitalize",
              tab === entry ? "border-transparent bg-fg text-bg" : "border-line text-muted",
            )}
          >
            {entry} · {counts[entry]}
          </button>
        ))}
      </div>

      {shops.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No shop yet"
          body="Requests land here once your shop is on the map and someone reserves an item."
          action={
            <Link
              to="/seller/settings"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-fg px-4 text-sm font-semibold text-bg"
            >
              Add a shop
            </Link>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={tab === "pending" ? "Nothing waiting" : `No ${tab} requests`}
          body={
            tab === "pending"
              ? "Every request has an answer. New ones show up here and in your notifications."
              : tab === "quotes"
                ? "Send a price from any pending request and it lands here until the buyer accepts."
                : "Try another filter, or wait for the next customer."
          }
        />
      ) : (
        <div className="space-y-2.5">
          {visible.map(({ request, shop }) => (
            <RequestCard key={request.id} request={request} shop={shop} />
          ))}
        </div>
      )}
    </div>
  );
}

type SellerStatus = "confirmed" | "declined" | "completed";

function RequestCard({ request, shop }: { request: SellerRequest; shop: SellerShop }) {
  const { setRequestStatus, replyToRequest, quote } = useSellerMutations();
  const [busy, setBusy] = useState(false);
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState(request.reply);
  const [quoting, setQuoting] = useState(false);
  const [amount, setAmount] = useState(request.quoteAmount ? String(request.quoteAmount) : "");
  const [quoteNote, setQuoteNote] = useState(request.quoteNote);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState(request.declineReason);

  const item = shop.catalog.find(
    (entry) => entry.name.toLowerCase() === request.itemName.toLowerCase(),
  );
  // The price the buyer saw: the locked deal price when there is one.
  const value = (request.unitPrice ?? item?.price ?? 0) * Math.max(1, request.qty);
  const listValue = request.listPrice ? request.listPrice * Math.max(1, request.qty) : null;
  const wa = waLink(request.contact);
  const who = request.customerName || request.contact || "Walk-in customer";
  const open = request.status === "pending";
  const live = request.status !== "cancelled";

  async function setStatus(next: SellerStatus, why?: string) {
    setBusy(true);
    try {
      await setRequestStatus({ bookingId: request.id, status: next, reason: why });
      toast.success(
        next === "confirmed"
          ? "Confirmed — the buyer sees it now"
          : next === "declined"
            ? "Declined"
            : "Marked picked up",
      );
      setDeclining(false);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function sendReply() {
    if (reply.trim().length < 2) {
      toast.error("Write a reply first");
      return;
    }
    setBusy(true);
    try {
      await replyToRequest({ bookingId: request.id, reply: reply.trim() });
      toast.success("Reply sent");
      setReplying(false);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function sendQuote() {
    const price = Number(amount.replace(/[^\d.]/g, ""));
    if (!price || price <= 0) {
      toast.error("Enter a price");
      return;
    }
    setBusy(true);
    try {
      await quote({ bookingId: request.id, amount: price, note: quoteNote.trim() || undefined });
      toast.success("Quote sent — waiting for the buyer");
      setQuoting(false);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-3xl border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {request.qty} × {request.itemName}
            <span className="ml-2 text-xs font-medium text-muted">
              {request.kind === "quote" ? "quote request" : "reservation"}
            </span>
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {who}
            {request.contact && request.customerName ? ` · ${request.contact}` : ""} ·{" "}
            {relativeTime(request.at)} · {shop.name}
          </p>
          {value ? (
            <p className="mt-0.5 flex flex-wrap items-baseline gap-1.5 text-xs">
              <span className="font-semibold tabular-nums text-fg">{naira(value)}</span>
              {request.dealPct !== null && listValue ? (
                <>
                  <span className="text-faint line-through tabular-nums">{naira(listValue)}</span>
                  <span className="font-semibold text-teal">−{request.dealPct}% deal</span>
                </>
              ) : null}
              {request.unitPrice !== null ? (
                <span className="text-faint">held at request time</span>
              ) : null}
            </p>
          ) : null}
          {request.note ? (
            <p className="mt-2 rounded-xl border border-line bg-bg px-2.5 py-1.5 text-xs">
              “{request.note}”
            </p>
          ) : null}

          {request.quoteAmount !== null ? (
            <p className="mt-2 rounded-xl border border-brand/30 bg-brand/5 px-2.5 py-1.5 text-xs text-brand">
              <span className="font-semibold">Quoted {naira(request.quoteAmount)}</span>
              {request.quoteNote ? ` · ${request.quoteNote}` : ""} ·{" "}
              {request.status === "pending" ? "waiting on the buyer" : request.status}
            </p>
          ) : null}

          {request.reply ? (
            <p className="mt-2 rounded-xl bg-brand/10 px-2.5 py-1.5 text-xs text-brand">
              You: {request.reply}
            </p>
          ) : null}

          {request.messages.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {request.messages.slice(-3).map((message) => (
                <li key={message.id} className="flex items-center gap-1.5 text-[11px]">
                  <MessageCircle className="size-3 shrink-0 text-faint" />
                  <span className="truncate text-muted">{message.kind}</span>
                  <DeliveryState message={message} />
                </li>
              ))}
            </ul>
          ) : null}

          {request.declineReason ? (
            <p className="mt-2 rounded-xl bg-line px-2.5 py-1.5 text-xs text-muted">
              Declined: {request.declineReason}
            </p>
          ) : null}

          {request.status === "completed" && request.completedAt ? (
            <p className="mt-2 text-xs text-emerald-400">
              Picked up {relativeTime(request.completedAt)} — the buyer can review now.
            </p>
          ) : null}
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize",
            request.status === "pending"
              ? "bg-brand/15 text-brand"
              : request.status === "confirmed"
                ? "bg-emerald-500/15 text-emerald-400"
                : request.status === "completed"
                  ? "bg-teal/15 text-teal"
                  : "bg-white/10 text-muted",
          )}
        >
          {request.status}
        </span>
      </div>

      {live ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {request.status === "pending" ? (
            <button
              type="button"
              onClick={() => void setStatus("confirmed")}
              disabled={busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-fg px-3.5 text-xs font-semibold text-bg disabled:opacity-60"
            >
              <Check className="size-3.5" /> Confirm
            </button>
          ) : null}
          {request.status === "pending" || request.status === "confirmed" ? (
            <button
              type="button"
              onClick={() => setQuoting((openState) => !openState)}
              disabled={busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-brand/40 px-3.5 text-xs font-semibold text-brand disabled:opacity-60"
            >
              <Tag className="size-3.5" /> {request.quoteAmount !== null ? "Re-quote" : "Quote"}
            </button>
          ) : null}
          {request.status === "confirmed" ? (
            <button
              type="button"
              onClick={() => void setStatus("completed")}
              disabled={busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-xs font-semibold text-teal disabled:opacity-60"
            >
              <PackageCheck className="size-3.5" /> Mark picked up
            </button>
          ) : null}
          {open ? (
            <button
              type="button"
              onClick={() => setDeclining((openState) => !openState)}
              disabled={busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-xs font-semibold text-muted disabled:opacity-60"
            >
              <X className="size-3.5" /> Decline
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setReplying((openState) => !openState)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-xs font-semibold text-muted"
          >
            <Send className="size-3.5" /> Reply
          </button>
          {wa ? (
            <a
              href={wa}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-teal/40 px-3.5 text-xs font-semibold text-teal"
            >
              <MessageCircle className="size-3.5" /> WhatsApp
            </a>
          ) : null}
        </div>
      ) : (
        <p className="mt-3 text-xs text-faint">The buyer cancelled this request.</p>
      )}

      {quoting && live ? (
        <div className="mt-2 space-y-2">
          <div className="flex gap-2">
            <input
              className={field}
              inputMode="numeric"
              placeholder="Price in ₦"
              aria-label="Quote amount"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
            <input
              className={field}
              placeholder="Note (optional)"
              aria-label="Quote note"
              value={quoteNote}
              onChange={(event) => setQuoteNote(event.target.value)}
            />
            <button
              type="button"
              onClick={() => void sendQuote()}
              disabled={busy}
              className="h-11 shrink-0 rounded-xl bg-fg px-4 text-sm font-semibold text-bg disabled:opacity-60"
            >
              Send
            </button>
          </div>
          <p className="text-[11px] text-faint">
            The request stays pending until the buyer accepts, then it locks at this price.
          </p>
        </div>
      ) : null}

      {declining && live ? (
        <div className="mt-2 flex gap-2">
          <input
            className={field}
            placeholder="Why? e.g. out of stock until Tuesday"
            aria-label="Decline reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <button
            type="button"
            onClick={() => void setStatus("declined", reason.trim() || undefined)}
            disabled={busy}
            className="h-11 shrink-0 rounded-xl border border-line px-4 text-sm font-semibold text-muted disabled:opacity-60"
          >
            Decline
          </button>
        </div>
      ) : null}

      {replying && live ? (
        <div className="mt-2 flex gap-2">
          <input
            className={field}
            placeholder={
              request.kind === "quote" ? "Your price and terms" : "Your reply to the customer"
            }
            value={reply}
            onChange={(event) => setReply(event.target.value)}
            aria-label="Reply to customer"
          />
          <button
            type="button"
            onClick={() => void sendReply()}
            disabled={busy}
            className="h-11 shrink-0 rounded-xl bg-fg px-4 text-sm font-semibold text-bg disabled:opacity-60"
          >
            Send
          </button>
        </div>
      ) : null}
    </article>
  );
}

/** What WhatsApp did with a seller message: queued, sent, or why it failed. */
function DeliveryState({ message }: { message: DeliveryMessage }) {
  if (message.status === "sent") {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
        delivered{message.provider === "console" ? " (simulated)" : ""}
      </span>
    );
  }
  if (message.status === "failed") {
    return (
      <span className="truncate font-semibold text-orange" title={message.lastError ?? undefined}>
        not sent{message.lastError ? ` · ${message.lastError}` : ""}
      </span>
    );
  }
  return (
    <span className="text-faint">
      queued{message.attempts > 0 ? ` · retry ${message.attempts}` : ""}
    </span>
  );
}
