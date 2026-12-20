import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Inbox, MessageCircle, Send, X } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeading, Stat } from "@/components/seller/ui";
import { cn } from "@/lib/cn";
import { naira, relativeTime, waLink } from "@/lib/seller/format";
import { useSeller } from "@/lib/seller/provider";
import { useSellerMutations } from "@/lib/convex/hooks";
import type { SellerRequest, SellerShop } from "@/lib/seller/types";

export const Route = createFileRoute("/seller/requests")({
  head: () => ({
    meta: [{ title: "Requests · Bazaar Seller" }],
  }),
  component: RequestsPage,
});

type Status = "all" | "pending" | "confirmed" | "declined";

const field =
  "h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm outline-none placeholder:text-faint focus:border-brand";

function RequestsPage() {
  const { shops } = useSeller();
  const [status, setStatus] = useState<Status>("pending");
  const [shopFilter, setShopFilter] = useState("all");

  const all = useMemo(
    () =>
      shops
        .flatMap((shop) => shop.requests.map((request) => ({ request, shop })))
        .sort((a, b) => b.request.at - a.request.at),
    [shops],
  );

  const counts = {
    all: all.length,
    pending: all.filter(({ request }) => request.status === "pending").length,
    confirmed: all.filter(({ request }) => request.status === "confirmed").length,
    declined: all.filter(({ request }) => request.status === "declined").length,
  };

  const visible = all.filter(
    ({ request, shop }) =>
      (status === "all" || request.status === status) &&
      (shopFilter === "all" || shop.id === shopFilter),
  );

  return (
    <div className="space-y-5">
      <PageHeading
        title="Requests"
        subtitle="Reservations and quote requests from your shop page. Confirm, decline or reply."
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
        <Stat label="Declined" value={counts.declined} hint="told the customer no" />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(["pending", "confirmed", "declined", "all"] as Status[]).map((entry) => (
          <button
            key={entry}
            type="button"
            onClick={() => setStatus(entry)}
            className={cn(
              "h-9 rounded-full border px-3.5 text-xs font-semibold capitalize",
              status === entry ? "border-transparent bg-fg text-bg" : "border-line text-muted",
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
          title={status === "pending" ? "Nothing waiting" : `No ${status} requests`}
          body={
            status === "pending"
              ? "Every request has an answer. New ones will show up here and in your notifications."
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

function RequestCard({ request, shop }: { request: SellerRequest; shop: SellerShop }) {
  const { setRequestStatus, replyToRequest } = useSellerMutations();
  const [busy, setBusy] = useState(false);
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState(request.reply);

  const item = shop.catalog.find(
    (entry) => entry.name.toLowerCase() === request.itemName.toLowerCase(),
  );
  const value = item ? item.price * Math.max(1, request.qty) : 0;
  const wa = waLink(request.contact);
  const who = request.customerName || request.contact || "Walk-in customer";

  async function setStatus(next: "confirmed" | "declined") {
    setBusy(true);
    try {
      await setRequestStatus({ bookingId: request.id, status: next });
      toast.success(next === "confirmed" ? "Confirmed" : "Declined");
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
            {value ? ` · ~${naira(value)}` : ""}
          </p>
          {request.note ? (
            <p className="mt-2 rounded-xl border border-line bg-bg px-2.5 py-1.5 text-xs">
              “{request.note}”
            </p>
          ) : null}
          {request.reply ? (
            <p className="mt-2 rounded-xl bg-brand/10 px-2.5 py-1.5 text-xs text-brand">
              You: {request.reply}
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
                : "bg-white/10 text-muted",
          )}
        >
          {request.status}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {request.status !== "confirmed" ? (
          <button
            type="button"
            onClick={() => void setStatus("confirmed")}
            disabled={busy}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-fg px-3.5 text-xs font-semibold text-bg disabled:opacity-60"
          >
            <Check className="size-3.5" /> Confirm
          </button>
        ) : null}
        {request.status !== "declined" ? (
          <button
            type="button"
            onClick={() => void setStatus("declined")}
            disabled={busy}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-xs font-semibold text-muted disabled:opacity-60"
          >
            <X className="size-3.5" /> Decline
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setReplying((open) => !open)}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-xs font-semibold text-muted"
        >
          <Send className="size-3.5" /> {request.kind === "quote" ? "Quote back" : "Reply"}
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

      {replying ? (
        <div className="mt-2 flex gap-2">
          <input
            className={field}
            placeholder={request.kind === "quote" ? "Your price and terms" : "Your reply to the customer"}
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
