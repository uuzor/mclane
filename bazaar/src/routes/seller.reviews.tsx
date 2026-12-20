import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Eye, EyeOff, Star } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeading, Stat } from "@/components/seller/ui";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/seller/format";
import { useSellerReviews, useSellerMutations } from "@/lib/convex/hooks";
import type { SellerReview } from "@/lib/seller/types";

export const Route = createFileRoute("/seller/reviews")({
  head: () => ({
    meta: [{ title: "Reviews · Bazaar Seller" }],
  }),
  component: ReviewsPage,
});

type ReviewId = SellerReview["id"];

function ReviewsPage() {
  const reviews = useSellerReviews();
  const { setReviewVisibility } = useSellerMutations();
  const [busyId, setBusyId] = useState<string | null>(null);

  const rows = reviews ?? [];
  const published = rows.filter((row) => row.status === "published");
  const average = published.length
    ? Math.round((published.reduce((sum, row) => sum + row.rating, 0) / published.length) * 10) / 10
    : 0;

  const distribution = useMemo(() => {
    const buckets = [0, 0, 0, 0, 0];
    for (const row of published) buckets[5 - row.rating] += 1;
    return buckets;
  }, [published]);

  async function toggle(id: ReviewId, status: "published" | "hidden") {
    setBusyId(id);
    try {
      await setReviewVisibility({ reviewId: id, status });
      toast.success(status === "hidden" ? "Hidden from buyers" : "Visible again");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeading
        title="Reviews"
        subtitle="Only buyers whose booking you confirmed can review. Hide anything abusive; hiding removes it from your rating."
      />

      <div className="grid grid-cols-3 gap-2.5">
        <Stat
          label="Rating"
          value={published.length ? average.toFixed(1) : "New"}
          tone={published.length ? "green" : "plain"}
          hint={published.length ? `${published.length} published` : "no reviews yet"}
          icon={Star}
        />
        <Stat label="Published" value={published.length} hint="counted in your rating" />
        <Stat label="Hidden" value={rows.length - published.length} hint="not shown to buyers" />
      </div>

      {published.length ? (
        <div className="space-y-1.5 rounded-3xl border border-line bg-surface p-4">
          {distribution.map((count, index) => {
            const stars = 5 - index;
            const pct = published.length ? Math.round((count / published.length) * 100) : 0;
            return (
              <div key={stars} className="flex items-center gap-2 text-xs text-muted">
                <span className="w-8 shrink-0 tabular-nums">{stars}★</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                  <span
                    className="block h-full rounded-full bg-orange"
                    style={{ width: `${pct}%` }}
                  />
                </span>
                <span className="w-8 shrink-0 text-right tabular-nums">{count}</span>
              </div>
            );
          })}
        </div>
      ) : null}

      {reviews === undefined ? (
        <p className="text-sm text-muted">Loading reviews…</p>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Star}
          title="No reviews yet"
          body="Confirm a request, mark it picked up, and the buyer can review you from their bookings page."
        />
      ) : (
        <div className="space-y-2.5">
          {rows.map((row) => (
            <article key={row.id} className="rounded-3xl border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {row.authorName}
                    <span className="ml-2 text-xs font-medium text-muted">{row.shopName}</span>
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-orange">
                    {Array.from({ length: row.rating }).map((_, index) => (
                      <Star key={index} className="size-3.5 fill-orange text-orange" />
                    ))}
                    <span className="ml-1 text-faint">{relativeTime(row.at)}</span>
                  </p>
                  {row.text ? <p className="mt-2 text-sm text-muted">{row.text}</p> : null}
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize",
                    row.status === "published"
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-white/10 text-muted",
                  )}
                >
                  {row.status}
                </span>
              </div>
              <button
                type="button"
                disabled={busyId === row.id}
                onClick={() =>
                  void toggle(row.id, row.status === "published" ? "hidden" : "published")
                }
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-xs font-semibold text-muted disabled:opacity-60"
              >
                {row.status === "published" ? (
                  <>
                    <EyeOff className="size-3.5" /> Hide
                  </>
                ) : (
                  <>
                    <Eye className="size-3.5" /> Unhide
                  </>
                )}
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
