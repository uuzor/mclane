import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  BadgePercent,
  Bell,
  BellOff,
  CheckCircle2,
  CircleDollarSign,
  Inbox,
  MessageSquareReply,
  Package,
  PackageX,
  Plus,
  Sparkles,
  Star,
  Store,
  Users,
  Wallet,
} from "lucide-react";
import { Card, EmptyState, PageHeading, Pill, Stat, type Tone } from "@/components/seller/ui";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { cn } from "@/lib/cn";
import { dayLabel, naira, nairaShort, percent, relativeTime } from "@/lib/seller/format";
import { useSeller } from "@/lib/seller/provider";
import type { SellerFeedEvent, SellerShop } from "@/lib/seller/types";

export const Route = createFileRoute("/seller/")({
  head: () => ({
    meta: [{ title: "Overview · Bazaar Seller" }],
  }),
  component: OverviewPage,
});

/**
 * Shops are invisible to buyers until an admin approves them, so a seller has to be
 * told where each shop stands instead of wondering why the map looks empty.
 */
function ReviewBanner({ shops }: { shops: SellerShop[] }) {
  const waiting = shops.filter((shop) => shop.status !== "approved");
  if (waiting.length === 0) return null;

  return (
    <div className="space-y-2">
      {waiting.map((shop) => {
        const rejected = shop.status === "rejected" || shop.status === "suspended";
        return (
          <div
            key={shop.id}
            className={cn(
              "rounded-2xl border px-4 py-3 text-sm",
              rejected
                ? "border-pink/40 bg-pink/10 text-pink"
                : "border-orange/40 bg-orange/10 text-orange",
            )}
          >
            <p className="font-semibold">
              {rejected ? `${shop.name} is not live` : `${shop.name} is in review`}
            </p>
            <p className="mt-0.5 text-xs opacity-90">
              {rejected
                ? shop.rejectionReason || "A reviewer paused this shop. Update it and reply to hear back."
                : "You can keep editing. Buyers see it as soon as a reviewer approves it, usually the same day."}
            </p>
            <Link
              to="/shop/$id"
              params={{ id: shop.slug }}
              className="mt-1.5 inline-flex text-xs font-semibold underline"
            >
              Preview what buyers will see
            </Link>
          </div>
        );
      })}
    </div>
  );
}

function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

const feedIcon = {
  request: Inbox,
  reply: MessageSquareReply,
  deal: BadgePercent,
  deal_ended: BellOff,
  catalog: Package,
  shop: Store,
  review: Star,
} as const;

function OverviewPage() {
  const { shops, overview, markSeen } = useSeller();
  const { user } = useCurrentUserState();
  const mounted = useMounted();

  if (!overview) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-3xl border border-line bg-surface" />
        <div className="h-64 animate-pulse rounded-3xl border border-line bg-surface" />
      </div>
    );
  }

  const { totals, series, topItems, attention, feed, unread } = overview;
  const lastWeek = series.slice(7).reduce((sum, day) => sum + day.requests, 0);
  const weekBefore = series.slice(0, 7).reduce((sum, day) => sum + day.requests, 0);
  const delta = weekBefore === 0 ? null : Math.round(((lastWeek - weekBefore) / weekBefore) * 100);
  const firstName =
    (user?.displayName ?? user?.primaryEmail?.split("@")[0] ?? "").split(/\s+/)[0] || "there";
  const confirmationRate = percent(totals.confirmed, totals.requests);
  const hasActivity = totals.requests > 0;

  return (
    <div className="space-y-5">
      <ReviewBanner shops={shops} />
      <PageHeading
        title={`Hello, ${firstName}`}
        subtitle={
          shops.length === 0
            ? "Add a shop to start selling on the map."
            : `${shops.length} shop${shops.length === 1 ? "" : "s"} · ${totals.pending} waiting · ${unread} unread`
        }
        actions={
          <>
            <Link
              to="/seller/deals"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-fg px-4 text-sm font-semibold text-bg"
            >
              <BadgePercent className="size-4" /> Publish a deal
            </Link>
            <span className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-medium text-muted">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-teal opacity-70" />
                <span className="relative inline-flex size-2 rounded-full bg-teal" />
              </span>
              Live
            </span>
          </>
        }
      />

      {attention.length > 0 ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {attention.map((item) => (
            <Link
              key={item.id}
              to={item.href}
              className={cn(
                "flex items-start gap-3 rounded-2xl border px-3.5 py-3",
                item.tone === "orange"
                  ? "border-orange/30 bg-orange/5"
                  : item.tone === "teal"
                    ? "border-teal/30 bg-teal/5"
                    : "border-brand/30 bg-brand/5",
              )}
            >
              <Sparkles
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  item.tone === "orange" ? "text-orange" : item.tone === "teal" ? "text-teal" : "text-brand",
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{item.label}</span>
                <span className="block text-xs text-muted">{item.detail}</span>
              </span>
              <ArrowRight className="mt-1 size-4 shrink-0 text-faint" />
            </Link>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
        <Stat
          label="Waiting on you"
          value={totals.pending}
          hint={totals.pending ? "requests to answer" : "all answered"}
          icon={Inbox}
          tone={totals.pending ? "brand" : "plain"}
        />
        <Stat
          label="Customers"
          value={totals.customers}
          hint={`${totals.newCustomers} new this week`}
          icon={Users}
        />
        <Stat
          label="Confirmed"
          value={nairaShort(totals.confirmedValue)}
          hint={`${totals.confirmed} confirmed · ${nairaShort(totals.pendingValue)} pending`}
          icon={Wallet}
          tone="green"
        />
        <Stat
          label="This week"
          value={lastWeek}
          hint={delta === null ? "first week" : `${delta >= 0 ? "+" : ""}${delta}% vs last week`}
          icon={CircleDollarSign}
          tone={delta !== null && delta > 0 ? "teal" : "plain"}
        />
        <Stat
          label="Rating"
          value={totals.reviewCount ? totals.rating.toFixed(1) : "New"}
          hint={
            totals.reviewCount
              ? `${totals.reviewCount} review${totals.reviewCount === 1 ? "" : "s"}`
              : "no reviews yet"
          }
          icon={Star}
          tone={totals.reviewCount ? "orange" : "plain"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <Card
          title="Requests, last 14 days"
          subtitle={`${totals.requests} all time · ${confirmationRate}% confirmed`}
          action={
            <Pill tone={totals.quotes ? "teal" : "plain"}>
              {totals.reserves} reserve · {totals.quotes} quote
            </Pill>
          }
          bodyClassName="pt-2"
        >
          {!hasActivity ? (
            <EmptyState
              icon={Inbox}
              title="No requests yet"
              body="Share your shop link or publish a deal — reservations and quote requests land here and on this chart."
              action={
                shops[0] ? (
                  <Link
                    to="/shop/$id"
                    params={{ id: shops[0].slug }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-fg px-4 text-sm font-semibold text-bg"
                  >
                    Open my shop page <ArrowRight className="size-4" />
                  </Link>
                ) : null
              }
            />
          ) : (
            <div className="h-52 w-full">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series} margin={{ top: 8, right: 6, left: -22, bottom: 0 }}>
                    <defs>
                      <linearGradient id="requestsFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7c5cff" stopOpacity={0.55} />
                        <stop offset="100%" stopColor="#7c5cff" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="confirmedFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2dd4bf" stopOpacity={0.4} />
                        <stop offset="100%" stopColor="#2dd4bf" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                    <XAxis
                      dataKey="day"
                      tickFormatter={dayLabel}
                      tick={{ fill: "#6b6d78", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      interval={1}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "#6b6d78", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={40}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "#1a1b20",
                        border: "1px solid rgba(255,255,255,.12)",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                      labelFormatter={(value) => dayLabel(String(value))}
                      formatter={(value, name) => [
                        String(value),
                        name === "confirmed" ? "confirmed" : "requests",
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="requests"
                      stroke="#7c5cff"
                      strokeWidth={2}
                      fill="url(#requestsFill)"
                    />
                    <Area
                      type="monotone"
                      dataKey="confirmed"
                      stroke="#2dd4bf"
                      strokeWidth={2}
                      fill="url(#confirmedFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full animate-pulse rounded-2xl bg-surface-2/50" />
              )}
            </div>
          )}
        </Card>

        <Card
          title="Updates"
          subtitle={unread ? `${unread} unread` : "You are all caught up"}
          action={
            unread ? (
              <button
                type="button"
                onClick={markSeen}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold text-muted"
              >
                <CheckCircle2 className="size-3.5" /> Mark read
              </button>
            ) : (
              <Bell className="size-4 text-faint" />
            )
          }
          bodyClassName="p-0"
        >
          {feed.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">
              Requests, replies, deals and catalog changes show up here.
            </p>
          ) : (
            <ul className="max-h-[340px] divide-y divide-line overflow-y-auto">
              {feed.slice(0, 12).map((event) => (
                <FeedRow key={event.id} event={event} unread={event.at > (overview.seenAt ?? 0)} />
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Top items" subtitle="Ranked by how often people asked">
          {topItems.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">
              No requests yet. When customers ask, your most-wanted items appear here.
            </p>
          ) : (
            <ul className="space-y-2">
              {topItems.map((item, index) => {
                const top = topItems[0]?.requests || 1;
                return (
                  <li key={item.name} className="flex items-center gap-3">
                    <span className="w-4 shrink-0 text-xs font-bold tabular-nums text-faint">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-medium">{item.name}</p>
                        <p className="shrink-0 text-xs text-muted tabular-nums">
                          {item.requests} ask{item.requests === 1 ? "" : "s"} · {naira(item.value)}
                        </p>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-brand to-pink"
                          style={{ width: `${Math.max(6, (item.requests / top) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="Shop health" subtitle="What buyers can see right now">
          <ul className="space-y-2 text-sm">
            <HealthRow
              icon={Package}
              label="Catalog"
              value={`${totals.items} item${totals.items === 1 ? "" : "s"}`}
              note={totals.soldOut ? `${totals.soldOut} sold out` : "all available"}
              tone={totals.soldOut ? "orange" : "plain"}
              to="/seller/catalog"
            />
            <HealthRow
              icon={BadgePercent}
              label="Deals"
              value={`${totals.liveDeals} live`}
              note={totals.liveDeals ? "showing on the map" : "nothing running"}
              tone={totals.liveDeals ? "green" : "plain"}
              to="/seller/deals"
            />
            <HealthRow
              icon={Users}
              label="Repeat customers"
              value={`${totals.repeatCustomers}`}
              note={`of ${totals.customers} total`}
              tone="plain"
              to="/seller/customers"
            />
            <HealthRow
              icon={CheckCircle2}
              label="Picked up"
              value={`${totals.completed}`}
              note={`${nairaShort(totals.completedValue)} handed over`}
              tone="teal"
              to="/seller/requests"
            />
            <HealthRow
              icon={PackageX}
              label="Confirmation rate"
              value={`${confirmationRate}%`}
              note={`${totals.confirmed} confirmed · ${totals.declined} declined`}
              tone={confirmationRate >= 50 ? "green" : "plain"}
              to="/seller/requests"
            />
          </ul>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link
              to="/seller/catalog"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-line text-sm font-semibold"
            >
              <Plus className="size-4" /> Add item
            </Link>
            <Link
              to="/seller/settings"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-line text-sm font-semibold"
            >
              <Store className="size-4" /> Shop details
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

function FeedRow({ event, unread }: { event: SellerFeedEvent; unread: boolean }) {
  const Icon = feedIcon[event.kind];
  const tone: Tone =
    event.kind === "request"
      ? "brand"
      : event.kind === "reply"
        ? "teal"
        : event.kind === "deal"
          ? "green"
          : event.kind === "deal_ended"
            ? "orange"
            : event.kind === "review"
              ? "orange"
              : "plain";

  return (
    <li>
      <Link to={event.href} className="flex items-start gap-3 px-4 py-3 hover:bg-surface-2/40">
        <span
          className={cn(
            "mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl border",
            tone === "brand"
              ? "border-brand/30 bg-brand/10 text-brand"
              : tone === "teal"
                ? "border-teal/30 bg-teal/10 text-teal"
                : tone === "green"
                  ? "border-green/30 bg-green/10 text-green"
                  : tone === "orange"
                    ? "border-orange/30 bg-orange/10 text-orange"
                    : "border-line bg-surface-2 text-muted",
          )}
        >
          <Icon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-sm", unread ? "font-semibold" : "font-medium")}>
            {event.title}
          </span>
          {event.body ? <span className="block truncate text-xs text-muted">{event.body}</span> : null}
          <span className="mt-0.5 block text-[11px] text-faint">
            {event.shopName} · {relativeTime(event.at)}
          </span>
        </span>
        {unread ? <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" /> : null}
      </Link>
    </li>
  );
}

function HealthRow({
  icon: Icon,
  label,
  value,
  note,
  tone,
  to,
}: {
  icon: typeof Package;
  label: string;
  value: string;
  note: string;
  tone: Tone;
  to: string;
}) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-3 rounded-xl px-1 py-1.5 hover:bg-surface-2/40">
        <Icon className="size-4 shrink-0 text-faint" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{label}</span>
          <span className="block text-xs text-muted">{note}</span>
        </span>
        <Pill tone={tone}>{value}</Pill>
      </Link>
    </li>
  );
}
