import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgePercent, Check, Clock3, Copy, Flame, MessageCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { Card, EmptyState, PageHeading, Stat } from "@/components/seller/ui";
import { cn } from "@/lib/cn";
import { dealUrl } from "@/lib/share";
import { naira, relativeTime } from "@/lib/seller/format";
import { useSeller } from "@/lib/seller/provider";
import { useSellerEventStats, useSellerMutations } from "@/lib/convex/hooks";
import type { SellerDeal, SellerShop } from "@/lib/seller/types";

export const Route = createFileRoute("/seller/deals")({
  head: () => ({
    meta: [{ title: "Deals · Bazaar Seller" }],
  }),
  component: DealsPage,
});

const durations = [
  { label: "1 hour", minutes: 60 },
  { label: "3 hours", minutes: 180 },
  { label: "Today", minutes: 600 },
  { label: "3 days", minutes: 4320 },
];

const field =
  "h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm outline-none placeholder:text-faint focus:border-brand";

function countdown(endsAt: number, now: number) {
  const left = endsAt - now;
  if (left <= 0) return "ended";
  const minutes = Math.floor(left / 60_000);
  if (minutes < 60) return `${minutes}m left`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m left`;
  return `${Math.floor(hours / 24)}d left`;
}

function DealsPage() {
  const { shops } = useSeller();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const stats = useSellerEventStats(7);
  const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
  const viewsFor = (dealId: string) =>
    stats?.deals.find((entry) => entry.dealId === dealId) ?? { views: 0, chats: 0 };

  const deals = shops.flatMap((shop) => shop.deals.map((deal) => ({ deal, shop })));
  const live = deals.filter(({ deal }) => deal.live && (!now || deal.endsAt > now));
  const ended = deals
    .filter(({ deal }) => !deal.live || (now ? deal.endsAt <= now : false))
    .sort((a, b) => b.deal.endsAt - a.deal.endsAt);
  const best = live.reduce((max, { deal }) => Math.max(max, deal.pct), 0);

  return (
    <div className="space-y-5">
      <PageHeading
        title="Deals"
        subtitle="Time-bound discounts that surface on the map and in the Deals feed."
      />

      {shops.length === 0 ? (
        <EmptyState
          icon={BadgePercent}
          title="No shop yet"
          body="Add a shop first — deals hang off a shop."
          action={
            <Link
              to="/seller/settings"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-fg px-4 text-sm font-semibold text-bg"
            >
              Add a shop
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Stat label="Live now" value={live.length} icon={Flame} tone={live.length ? "orange" : "plain"} />
            <Stat label="Biggest discount" value={best ? `${best}%` : "—"} hint="on a live deal" />
            <Stat
              label="WhatsApp chats"
              value={stats?.chats ?? 0}
              icon={MessageCircle}
              hint={`${count(stats?.views ?? 0, "view")} · 7 days`}
              tone={stats?.chats ? "green" : "plain"}
            />
            <Stat label="Ended" value={ended.length} hint="last 30 days" />
          </div>

          <DealForm shops={shops} />

          <Card
            title="Live deals"
            subtitle={live.length ? `${live.length} running` : "nothing running right now"}
            bodyClassName={live.length ? "p-0" : undefined}
          >
            {live.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">
                Publish one above — it appears on your shop page and the Deals tab immediately.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {live.map(({ deal, shop }) => (
                  <li key={deal.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-pink to-orange text-xs font-extrabold text-white">
                      -{deal.pct}%
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{deal.title}</p>
                      <p className="truncate text-xs text-muted">
                        {shop.name}
                        {deal.detail ? ` · ${deal.detail}` : ""}
                      </p>
                      <p className="truncate text-[11px] text-faint">{dealScope(deal, shop)}</p>
                      <p className="truncate text-[11px] text-faint">
                        {count(viewsFor(deal.id).views, "view")} ·{" "}
                        {count(viewsFor(deal.id).chats, "WhatsApp chat")}
                        this week
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange tabular-nums">
                      <Clock3 className="size-3.5" />
                      {now ? countdown(deal.endsAt, now) : relativeTime(deal.endsAt)}
                    </span>
                    <CopyLink dealId={deal.id} />
                    <EndButton dealId={deal.id} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {ended.length > 0 ? (
            <Card title="Ended" subtitle="Kept for the record" bodyClassName="p-0">
              <ul className="divide-y divide-line">
                {ended.slice(0, 10).map(({ deal, shop }) => (
                  <li key={deal.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <span className="w-10 shrink-0 text-xs font-bold text-faint tabular-nums">
                      -{deal.pct}%
                    </span>
                    <span className="min-w-0 flex-1 truncate text-muted">{deal.title}</span>
                    <span className="shrink-0 text-xs text-faint">{shop.name}</span>
                    <span className="w-20 shrink-0 text-right text-xs text-faint">
                      {relativeTime(deal.endsAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}

function DealForm({ shops }: { shops: SellerShop[] }) {
  const { publishDeal } = useSellerMutations();
  const [shopId, setShopId] = useState<string>(shops[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [pct, setPct] = useState(20);
  const [minutes, setMinutes] = useState(60);
  const [scope, setScope] = useState<"shop" | "items">("shop");
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [minQty, setMinQty] = useState(1);
  const [cap, setCap] = useState("");
  const [startIn, setStartIn] = useState(0);
  const [publishing, setPublishing] = useState(false);

  const shop = shops.find((entry) => entry.id === shopId) ?? shops[0];

  async function publish() {
    if (!shop) return;
    if (title.trim().length < 3) {
      toast.error("Give the deal a title");
      return;
    }
    setPublishing(true);
    try {
      const startsAt = startIn > 0 ? Date.now() + startIn * 60_000 : undefined;
      await publishDeal({
        shopId: shop.id,
        title: title.trim(),
        detail: detail.trim(),
        pct,
        minutes,
        scope,
        ...(scope === "items" ? { itemIds: itemIds as never[] } : {}),
        minQty,
        redemptionLimit: cap ? Number(cap) : undefined,
        ...(startsAt ? { startsAt } : {}),
      });
      toast.success(startsAt ? "Deal scheduled" : "Deal is live");
      setTitle("");
      setDetail("");
      setItemIds([]);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setPublishing(false);
    }
  }

  return (
    <Card title="Publish a deal" subtitle="Pick a discount and how long it should run.">
      <div className="grid gap-2.5">
        {shops.length > 1 ? (
          <select
            aria-label="Shop for this deal"
            value={shopId}
            onChange={(event) => setShopId(event.target.value)}
            className={field}
          >
            {shops.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        ) : null}
        <input
          className={field}
          placeholder="Deal title, e.g. Fresh tilapia, today only"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-label="Deal title"
        />
        <input
          className={field}
          placeholder="Details (optional)"
          value={detail}
          onChange={(event) => setDetail(event.target.value)}
          aria-label="Deal details"
        />
        <div className="flex flex-wrap items-center gap-3">
          <span className="w-16 text-sm font-semibold tabular-nums">{pct}% off</span>
          <input
            type="range"
            min={5}
            max={70}
            step={5}
            value={pct}
            onChange={(event) => setPct(+event.target.value)}
            aria-label="Discount percent"
            className="min-w-40 flex-1 accent-[#7c5cff]"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["shop", "Whole shop"],
              ["items", "Chosen items"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setScope(value)}
              className={cn(
                "h-9 rounded-full border px-3.5 text-xs font-semibold",
                scope === value ? "border-transparent bg-fg text-bg" : "border-line text-muted",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {scope === "items" ? (
          <div className="rounded-xl border border-line p-2">
            {shop.catalog.length === 0 ? (
              <p className="px-2 py-1 text-xs text-muted">
                Add items to the catalog first, then a deal can point at them.
              </p>
            ) : (
              <ul className="max-h-44 space-y-1 overflow-y-auto">
                {shop.catalog.map((item) => {
                  const checked = itemIds.includes(item.id);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setItemIds((current) =>
                            checked
                              ? current.filter((id) => id !== item.id)
                              : [...current, item.id],
                          )
                        }
                        aria-pressed={checked}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm",
                          checked ? "bg-surface-2 font-semibold" : "text-muted",
                        )}
                      >
                        <span
                          className={cn(
                            "grid size-4 place-items-center rounded border",
                            checked ? "border-brand bg-brand text-white" : "border-line",
                          )}
                        >
                          {checked ? <Check className="size-3" /> : null}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{item.name}</span>
                        <span className="shrink-0 text-xs tabular-nums text-faint">
                          {naira(item.price)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted">
            Deal price at
            <input
              type="number"
              min={1}
              max={99}
              value={minQty}
              onChange={(event) => setMinQty(Math.max(1, Math.min(99, +event.target.value || 1)))}
              aria-label="Minimum quantity for the deal"
              className="h-9 w-16 rounded-lg border border-line bg-surface px-2 text-sm tabular-nums outline-none focus:border-brand"
            />
            or more
          </label>
          <label className="flex items-center gap-2 text-xs text-muted">
            Stop after
            <input
              type="number"
              min={1}
              placeholder="no limit"
              value={cap}
              onChange={(event) => setCap(event.target.value.replace(/\D/g, ""))}
              aria-label="Redemption limit"
              className="h-9 w-24 rounded-lg border border-line bg-surface px-2 text-sm tabular-nums outline-none placeholder:text-faint focus:border-brand"
            />
            redemptions
          </label>
          <label className="flex items-center gap-2 text-xs text-muted">
            Start
            <select
              value={startIn}
              onChange={(event) => setStartIn(Number(event.target.value))}
              aria-label="When the deal starts"
              className="h-9 rounded-lg border border-line bg-surface px-2 text-sm outline-none focus:border-brand"
            >
              <option value={0}>now</option>
              <option value={30}>in 30 min</option>
              <option value={120}>in 2 hours</option>
              <option value={1440}>tomorrow</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          {durations.map((duration) => (
            <button
              key={duration.label}
              type="button"
              onClick={() => setMinutes(duration.minutes)}
              className={cn(
                "h-9 rounded-full border px-3.5 text-xs font-semibold",
                minutes === duration.minutes
                  ? "border-transparent bg-fg text-bg"
                  : "border-line text-muted",
              )}
            >
              {duration.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void publish()}
          disabled={publishing || (scope === "items" && itemIds.length === 0)}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-fg text-sm font-semibold text-bg disabled:opacity-60 sm:w-56"
        >
          <Plus className="size-4" /> {publishing ? "Publishing…" : "Publish deal"}
        </button>
      </div>
    </Card>
  );
}

/** "3 items · 2+ · 4 of 10 left" — what the deal actually covers. */
function dealScope(deal: SellerDeal, shop: SellerShop) {
  const parts: string[] = [];
  if (deal.scope === "items") {
    const names = shop.catalog
      .filter((item) => deal.itemIds.includes(item.id))
      .map((item) => item.name);
    parts.push(names.length ? names.slice(0, 2).join(", ") + (names.length > 2 ? ` +${names.length - 2}` : "") : "no items");
  } else {
    parts.push("whole shop");
  }
  if (deal.minQty > 1) parts.push(`${deal.minQty}+ only`);
  if (deal.remaining !== null) parts.push(`${deal.redeemed}/${deal.redemptionLimit} used`);
  if (deal.startsAt > Date.now()) parts.push("starts later");
  return parts.join(" · ");
}

/** The link a seller pastes into their WhatsApp status: it opens this offer. */
function CopyLink({ dealId }: { dealId: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard
          .writeText(dealUrl(dealId))
          .then(() => toast.success("Link copied — paste it in your WhatsApp status"))
          .catch(() => toast.error("Could not copy the link"));
      }}
      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-line px-2.5 text-xs font-medium text-muted"
    >
      <Copy className="size-3" /> Link
    </button>
  );
}

function EndButton({ dealId }: { dealId: SellerShop["deals"][number]["id"] }) {
  const { expireDeal } = useSellerMutations();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        setBusy(true);
        expireDeal({ dealId })
          .then(() => toast.success("Deal ended"))
          .catch((error: Error) => toast.error(error.message))
          .finally(() => setBusy(false));
      }}
      disabled={busy}
      className="h-8 shrink-0 rounded-full border border-line px-3 text-xs font-medium text-muted disabled:opacity-60"
    >
      End
    </button>
  );
}
