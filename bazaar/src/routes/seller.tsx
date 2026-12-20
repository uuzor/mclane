import { useEffect, useState } from "react";
import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import {
  BadgePercent,
  Inbox,
  LayoutDashboard,
  LogIn,
  Map as MapIcon,
  Package,
  Star,
  Store,
  Users,
} from "lucide-react";
import { AccountChip } from "@/components/account-chip";
import { Wordmark } from "@/components/brand";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { cn } from "@/lib/cn";
import { SellerProvider, useSeller } from "@/lib/seller/provider";

export const Route = createFileRoute("/seller")({
  head: () => ({
    meta: [{ title: "Seller · Bazaar" }],
  }),
  component: SellerLayout,
});

const nav = [
  { to: "/seller", label: "Overview", icon: LayoutDashboard },
  { to: "/seller/requests", label: "Requests", icon: Inbox },
  { to: "/seller/catalog", label: "Catalog", icon: Package },
  { to: "/seller/reviews", label: "Reviews", icon: Star },
  { to: "/seller/customers", label: "Customers", icon: Users },
  { to: "/seller/deals", label: "Deals", icon: BadgePercent },
  { to: "/seller/settings", label: "Settings", icon: Store },
] as const;

function SellerLayout() {
  const { user, isPending } = useCurrentUserState();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const ready = mounted && !isPending;

  if (!ready) {
    return (
      <div className="min-h-dvh bg-bg px-4 py-6">
        <div className="mx-auto h-48 max-w-6xl animate-pulse rounded-3xl border border-line bg-surface" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-dvh bg-bg px-4 py-16">
        <div className="mx-auto max-w-md rounded-3xl border border-line bg-surface p-6">
          <Wordmark className="text-base" />
          <p className="mt-4 text-base font-semibold">Sign in to manage your shops</p>
          <p className="mt-1 text-sm text-muted">
            Your shops, deals, customers and requests live with your account, on every device.
          </p>
          <Link
            to="/login"
            search={{ redirect: "/seller" }}
            className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-fg px-5 text-sm font-semibold text-bg"
          >
            <LogIn className="size-4" /> Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <SellerProvider>
      <SellerFrame />
    </SellerProvider>
  );
}

function SellerFrame() {
  const { shops, overview } = useSeller();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  const pending = shops.reduce(
    (total, shop) => total + shop.requests.filter((request) => request.status === "pending").length,
    0,
  );
  const unread = overview?.unread ?? 0;

  const isActive = (to: string) =>
    to === "/seller" ? pathname === "/seller" || pathname === "/seller/" : pathname.startsWith(to);

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Wordmark className="text-base" />
            <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
              Seller
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm font-medium text-muted"
            >
              <MapIcon className="size-4" />
              <span className="hidden sm:inline">Map</span>
            </Link>
            <AccountChip />
          </div>
        </div>

        <nav
          aria-label="Seller sections"
          className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-2 [mask-image:linear-gradient(to_right,black_calc(100%-20px),transparent)] lg:hidden"
        >
          {nav.map((item) => {
            const active = isActive(item.to);
            const badge = item.to === "/seller/requests" ? pending : 0;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12.5px] font-medium",
                  active ? "bg-fg text-bg" : "text-muted",
                )}
              >
                <item.icon className="size-4" />
                {item.label}
                {badge > 0 ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[10px] font-bold tabular-nums",
                      active ? "bg-bg/20 text-bg" : "bg-brand/20 text-brand",
                    )}
                  >
                    {badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </header>

      <div className="mx-auto flex w-full max-w-6xl gap-6 px-4 pb-16 pt-5 lg:px-6">
        <aside className="hidden w-56 shrink-0 lg:block">
          <div className="sticky top-24 space-y-1">
            {nav.map((item) => {
              const active = isActive(item.to);
              const badge = item.to === "/seller/requests" ? pending : 0;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium",
                    active ? "bg-surface text-fg" : "text-muted hover:bg-surface/60 hover:text-fg",
                  )}
                >
                  <item.icon className={cn("size-4", active ? "text-brand" : "")} />
                  <span className="flex-1">{item.label}</span>
                  {badge > 0 ? (
                    <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[11px] font-bold tabular-nums text-brand">
                      {badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}

            <div className="mt-4 rounded-2xl border border-line bg-surface p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">
                This account
              </p>
              <p className="mt-1 text-sm font-semibold">
                {shops.length} shop{shops.length === 1 ? "" : "s"}
              </p>
              <p className="text-xs text-muted">
                {overview
                  ? `${overview.totals.customers} customers · ${unread} unread`
                  : "Loading…"}
              </p>
              <Link
                to="/seller/settings"
                className="mt-2 inline-flex text-xs font-medium text-brand underline underline-offset-4"
              >
                Manage shops
              </Link>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
