import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ChevronDown,
  MessageCircle,
  Repeat,
  Search,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { Card, EmptyState, PageHeading, Pill, Stat } from "@/components/seller/ui";
import { cn } from "@/lib/cn";
import { naira, relativeTime, shortDate, waLink } from "@/lib/seller/format";
import { shopInitials } from "@/lib/seller/provider";
import { useSellerCustomers } from "@/lib/convex/hooks";
import type { SellerCustomer } from "@/lib/seller/types";

export const Route = createFileRoute("/seller/customers")({
  head: () => ({
    meta: [{ title: "Customers · Bazaar Seller" }],
  }),
  component: CustomersPage,
});

type Sort = "recent" | "value" | "requests";

function CustomersPage() {
  const live = useSellerCustomers();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const [open, setOpen] = useState<string | null>(null);

  const customers = live ?? null;

  const rows = useMemo(() => {
    if (!customers) return [];
    const needle = query.trim().toLowerCase();
    const filtered = needle
      ? customers.filter(
          (customer) =>
            customer.name.toLowerCase().includes(needle) ||
            customer.contact.toLowerCase().includes(needle),
        )
      : customers;
    const sorted = [...filtered];
    if (sort === "value") sorted.sort((a, b) => b.value - a.value || b.lastAt - a.lastAt);
    else if (sort === "requests") sorted.sort((a, b) => b.requests - a.requests || b.lastAt - a.lastAt);
    else sorted.sort((a, b) => b.lastAt - a.lastAt);
    return sorted;
  }, [customers, query, sort]);

  const now = Date.now();
  const weekAgo = now - 7 * 86_400_000;
  const total = customers?.length ?? 0;
  const fresh = customers?.filter((customer) => customer.firstAt > weekAgo).length ?? 0;
  const repeat = customers?.filter((customer) => customer.requests > 1).length ?? 0;
  const value = customers?.reduce((sum, customer) => sum + customer.value, 0) ?? 0;

  return (
    <div className="space-y-5">
      <PageHeading
        title="Customers"
        subtitle="Everyone who reserved something or asked for a quote, with what they asked for."
      />

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label="Customers" value={total} icon={Users} />
        <Stat label="New this week" value={fresh} icon={UserPlus} tone={fresh ? "brand" : "plain"} />
        <Stat label="Repeat" value={repeat} icon={Repeat} hint="asked more than once" />
        <Stat label="Asked-for value" value={naira(value)} icon={Sparkles} tone="green" />
      </div>

      {customers === null ? (
        <div className="h-64 animate-pulse rounded-3xl border border-line bg-surface" />
      ) : customers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No customers yet"
          body="When someone reserves an item or asks for a quote on your shop page, they show up here with their history."
          action={
            <Link
              to="/seller/settings"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-fg px-4 text-sm font-semibold text-bg"
            >
              Share my shop link
            </Link>
          }
        />
      ) : (
        <Card
          title="Customer list"
          subtitle={`${rows.length} of ${total}`}
          action={
            <div className="flex items-center gap-2">
              <select
                aria-label="Sort customers"
                value={sort}
                onChange={(event) => setSort(event.target.value as Sort)}
                className="h-9 rounded-full border border-line bg-bg px-3 text-xs font-semibold text-muted outline-none focus:border-brand"
              >
                <option value="recent">Most recent</option>
                <option value="value">Highest value</option>
                <option value="requests">Most requests</option>
              </select>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Name or phone"
                  aria-label="Search customers"
                  className="h-9 w-36 rounded-full border border-line bg-bg pl-9 pr-3 text-sm outline-none placeholder:text-faint focus:border-brand sm:w-48"
                />
              </div>
            </div>
          }
          bodyClassName="p-0"
        >
          {rows.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">
              No customer matches “{query}”.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {rows.map((customer) => (
                <CustomerRow
                  key={customer.id}
                  customer={customer}
                  open={open === customer.id}
                  onToggle={() => setOpen(open === customer.id ? null : customer.id)}
                />
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function CustomerRow({
  customer,
  open,
  onToggle,
}: {
  customer: SellerCustomer;
  open: boolean;
  onToggle: () => void;
}) {
  const wa = waLink(customer.contact);
  const initials = shopInitials(customer.name) || "?";
  const isNew = customer.firstAt > Date.now() - 7 * 86_400_000;

  return (
    <li>
      <div className="flex items-start gap-3 px-4 py-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface-2 text-xs font-bold text-muted">
          {initials}
        </span>
        <button type="button" onClick={onToggle} className="min-w-0 flex-1 text-left">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-sm font-semibold">{customer.name}</span>
            {isNew ? <Pill tone="brand">new</Pill> : null}
            {customer.requests > 1 ? <Pill tone="teal">{customer.requests}×</Pill> : null}
            {customer.pending > 0 ? <Pill tone="orange">{customer.pending} waiting</Pill> : null}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">
            {customer.contact || "no phone given"} · last {relativeTime(customer.lastAt)} ·{" "}
            {customer.shops.map((shop) => shop.name).join(", ")}
          </span>
          <span className="mt-0.5 block text-xs font-semibold text-muted tabular-nums sm:hidden">
            {naira(customer.value)} · {customer.qty} item{customer.qty === 1 ? "" : "s"}
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="hidden text-right sm:block">
            <span className="block text-sm font-semibold tabular-nums">{naira(customer.value)}</span>
            <span className="block text-[11px] text-faint">{customer.qty} item{customer.qty === 1 ? "" : "s"}</span>
          </span>
          {wa ? (
            <a
              href={wa}
              target="_blank"
              rel="noreferrer"
              aria-label={`Message ${customer.name} on WhatsApp`}
              className="grid size-9 place-items-center rounded-full border border-teal/40 text-teal"
            >
              <MessageCircle className="size-4" />
            </a>
          ) : null}
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-label={open ? "Hide history" : "Show history"}
            className="grid size-9 place-items-center rounded-full border border-line text-muted"
          >
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
          </button>
        </div>
      </div>

      {open ? (
        <div className="border-t border-line bg-bg/40 px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">
            History · since {shortDate(customer.firstAt)}
          </p>
          <ul className="mt-2 space-y-1.5">
            {customer.history.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {entry.qty} × {entry.itemName}
                    {entry.kind === "quote" ? " · quote" : ""}
                  </span>
                  <span className="block text-xs text-muted">
                    {entry.shopName} · {shortDate(entry.at)}
                    {entry.note ? ` · “${entry.note}”` : ""}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    entry.status === "confirmed"
                      ? "bg-emerald-500/15 text-emerald-400"
                      : entry.status === "declined"
                        ? "bg-white/10 text-muted"
                        : "bg-brand/15 text-brand",
                  )}
                >
                  {entry.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}
