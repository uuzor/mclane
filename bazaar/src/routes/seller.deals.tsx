import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgePercent, Clock3, Flame, Plus } from "lucide-react";
import { toast } from "sonner";
import { Card, EmptyState, PageHeading, Stat } from "@/components/seller/ui";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/seller/format";
import { useSeller } from "@/lib/seller/provider";
import { useSellerMutations } from "@/lib/convex/hooks";
import type { SellerShop } from "@/lib/seller/types";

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

  const deals = shops.flatMap((shop) => shop.deals.map((deal) => ({ deal, shop })));
  const live = deals.filter(({ deal }) => deal.active && (!now || deal.endsAt > now));
  const ended = deals
    .filter(({ deal }) => !deal.active || (now ? deal.endsAt <= now : false))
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
          <div className="grid grid-cols-3 gap-2.5">
            <Stat label="Live now" value={live.length} icon={Flame} tone={live.length ? "orange" : "plain"} />
            <Stat label="Biggest discount" value={best ? `${best}%` : "—"} hint="on a live deal" />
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
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange tabular-nums">
                      <Clock3 className="size-3.5" />
                      {now ? countdown(deal.endsAt, now) : relativeTime(deal.endsAt)}
                    </span>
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
      await publishDeal({
        shopId: shop.id,
        title: title.trim(),
        detail: detail.trim(),
        pct,
        minutes,
      });
      toast.success("Deal is live");
      setTitle("");
      setDetail("");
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
          disabled={publishing}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-fg text-sm font-semibold text-bg disabled:opacity-60 sm:w-56"
        >
          <Plus className="size-4" /> {publishing ? "Publishing…" : "Publish deal"}
        </button>
      </div>
    </Card>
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
