import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  BadgeCheck,
  Clock3,
  LogIn,
  MapPin,
  MessageSquare,
  Package,
  ShieldCheck,
  Store,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Card, EmptyState, PageHeading, Pill, Stat, type Tone } from "@/components/seller/ui";
import { Wordmark } from "@/components/brand";
import { cn } from "@/lib/cn";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import {
  useIsAdmin,
  useModerationDetail,
  useModerationMutations,
  useModerationQueue,
} from "@/lib/convex/hooks";
import { naira, relativeTime } from "@/lib/seller/format";

export const Route = createFileRoute("/admin/shops")({
  head: () => ({
    meta: [{ title: "Shop review · Bazaar" }],
  }),
  component: AdminShopsPage,
});

const statusTone: Record<string, Tone> = {
  pending: "orange",
  approved: "green",
  rejected: "pink",
  suspended: "pink",
};

function AdminShopsPage() {
  const { user, isPending } = useCurrentUserState();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const admin = useIsAdmin();
  const queue = useModerationQueue();
  const [selected, setSelected] = useState<string | null>(null);

  if (!mounted || isPending) {
    return (
      <div className="min-h-dvh bg-bg px-4 py-6">
        <div className="mx-auto h-48 max-w-5xl animate-pulse rounded-3xl border border-line bg-surface" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-dvh bg-bg px-4 py-16">
        <div className="mx-auto max-w-md rounded-3xl border border-line bg-surface p-6">
          <Wordmark className="text-base" />
          <p className="mt-4 text-base font-semibold">Sign in to review shops</p>
          <p className="mt-1 text-sm text-muted">Only accounts listed in ADMIN_EMAILS can review.</p>
          <Link
            to="/login"
            search={{ redirect: "/admin/shops" }}
            className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-fg px-5 text-sm font-semibold text-bg"
          >
            <LogIn className="size-4" /> Sign in
          </Link>
        </div>
      </div>
    );
  }

  if (admin === false) {
    return (
      <div className="min-h-dvh bg-bg px-4 py-16">
        <div className="mx-auto max-w-md rounded-3xl border border-line bg-surface p-6">
          <ShieldCheck className="size-6 text-muted" />
          <p className="mt-3 text-base font-semibold">This account cannot review shops</p>
          <p className="mt-1 text-sm text-muted">
            Add your email to <code className="rounded bg-muted/10 px-1">ADMIN_EMAILS</code> on the
            Convex deployment, then reload.
          </p>
          <Link to="/" className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-fg px-5 text-sm font-semibold text-bg">
            <ArrowLeft className="size-4" /> Back to the map
          </Link>
        </div>
      </div>
    );
  }

  const waiting = queue?.waiting ?? [];
  const recent = queue?.recent ?? [];

  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Wordmark className="text-sm" />
            <Pill tone="orange">
              <ShieldCheck className="size-3" /> Review
            </Pill>
          </div>
          <Link to="/" className="text-xs font-semibold text-muted hover:text-fg">
            Back to map
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">
        <PageHeading
          title="Shop review"
          subtitle="A shop stays invisible to buyers until you approve it. Rejecting needs a reason the seller sees on their dashboard."
        />

        <div className="grid grid-cols-3 gap-2.5">
          <Stat label="Waiting" value={waiting.length} tone={waiting.length ? "orange" : "plain"} />
          <Stat label="Decided recently" value={recent.length} />
          <Stat
            label="Approved today"
            value={recent.filter((event) => event.action === "approve").length}
            tone="green"
          />
        </div>

        {waiting.length === 0 ? (
          <EmptyState
            icon={BadgeCheck}
            title="Nothing waiting"
            body="New shops from the dashboard and the WhatsApp bot land here for a look before they go public."
          />
        ) : (
          <div className="space-y-2.5">
            {waiting.map((shop) => (
              <button
                key={shop.id}
                onClick={() => setSelected(shop.id === selected ? null : shop.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-2xl border bg-surface p-3 text-left transition",
                  selected === shop.id ? "border-fg" : "border-line hover:border-muted",
                )}
              >
                <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-bg text-faint">
                  {shop.photoUrl ? (
                    <img src={shop.photoUrl} alt="" className="size-full object-cover" />
                  ) : (
                    <Store className="size-5" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold">{shop.name}</span>
                    <Pill tone={statusTone[shop.status] ?? "plain"}>{shop.status}</Pill>
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3" /> {shop.neighborhood || shop.city}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Package className="size-3" /> {shop.itemCount} items
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock3 className="size-3" /> {relativeTime(shop.submittedAt)}
                    </span>
                    {shop.source === "whatsapp" ? <Pill tone="teal">WhatsApp</Pill> : null}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}

        {selected ? <ReviewPanel shopId={selected} onDone={() => setSelected(null)} /> : null}

        {recent.length ? (
          <Card title="Recent decisions" subtitle="Audit trail, newest first">
            <ul className="divide-y divide-line">
              {recent.map((event) => (
                <li key={event.id} className="flex items-start gap-2 py-2 text-xs">
                  <Pill tone={event.action === "approve" ? "green" : "pink"}>{event.action}</Pill>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{event.shopName}</p>
                    <p className="text-muted">
                      {event.byEmail} · {relativeTime(event.at)}
                      {event.reason ? ` · ${event.reason}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </main>
    </div>
  );
}

function ReviewPanel({ shopId, onDone }: { shopId: string; onDone: () => void }) {
  const detail = useModerationDetail(shopId);
  const { decide } = useModerationMutations();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: "approve" | "reject" | "suspend") {
    setBusy(true);
    try {
      await decide({ shopId: shopId as never, action, reason: reason.trim() || undefined });
      toast.success(
        action === "approve" ? "Approved — live for buyers" : action === "reject" ? "Rejected" : "Suspended",
      );
      setReason("");
      onDone();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!detail) {
    return <div className="h-40 animate-pulse rounded-3xl border border-line bg-surface" />;
  }

  return (
    <Card
      title={detail.name}
      subtitle={`${detail.category} · ${detail.city} · submitted ${relativeTime(detail.submittedAt)}`}
      action={<Pill tone={statusTone[detail.status] ?? "plain"}>{detail.status}</Pill>}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <p className="text-sm text-muted">{detail.blurb || "No description given."}</p>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <dt className="text-muted">Address</dt>
              <dd className="font-semibold">{detail.address || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted">Phone</dt>
              <dd className="font-semibold">{detail.phone || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted">Hours</dt>
              <dd className="font-semibold">
                {detail.hours || `${detail.open}:00 – ${detail.close}:00`}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Source</dt>
              <dd className="font-semibold">{detail.source}</dd>
            </div>
          </dl>

          {detail.items.length ? (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Catalog · {detail.items.length}
              </p>
              <ul className="mt-1.5 space-y-1">
                {detail.items.slice(0, 8).map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">{item.name}</span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {naira(item.price)}
                      {item.unit ? ` / ${item.unit}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-muted">No catalog items yet.</p>
          )}

          {detail.media.length ? (
            <div className="flex flex-wrap gap-1.5">
              {detail.media.slice(0, 6).map((asset) =>
                asset.url ? (
                  <img
                    key={asset.id}
                    src={asset.url}
                    alt=""
                    className="size-16 rounded-lg border border-line object-cover"
                  />
                ) : null,
              )}
            </div>
          ) : null}
        </div>

        <div className="space-y-3">
          <div className="rounded-2xl border border-line bg-bg p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
              <MessageSquare className="size-3.5" /> WhatsApp thread
              {detail.channel ? ` · ${detail.channel.displayName || detail.channel.waId}` : ""}
            </p>
            <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto">
              {detail.transcript.length ? (
                detail.transcript.map((message) => (
                  <p
                    key={message.id}
                    className={cn(
                      "max-w-[92%] rounded-xl px-2.5 py-1.5 text-xs",
                      message.direction === "in"
                        ? "ml-auto bg-fg text-bg"
                        : "border border-line bg-surface",
                    )}
                  >
                    {message.body || `[${message.type}]`}
                  </p>
                ))
              ) : (
                <p className="text-xs text-muted">No messages — this shop came from the dashboard.</p>
              )}
            </div>
          </div>

          <label className="block text-xs font-semibold text-muted">
            Reason (required to reject)
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={2}
              placeholder="e.g. the address does not look like a real shop"
              className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm font-normal text-fg outline-none focus:border-fg"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy}
              onClick={() => void run("approve")}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-fg px-4 text-sm font-semibold text-bg disabled:opacity-50"
            >
              <BadgeCheck className="size-4" /> Approve
            </button>
            <button
              disabled={busy || !reason.trim()}
              onClick={() => void run("reject")}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold disabled:opacity-50"
            >
              <XCircle className="size-4" /> Reject
            </button>
            <button
              disabled={busy}
              onClick={() => void run("suspend")}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold text-muted disabled:opacity-50"
            >
              Suspend
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
}
