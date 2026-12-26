import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY_MS, freshnessLabel, isFresh, rankOffers } from "./offers.ts";

const NOW = 1_700_000_000_000;
const fresh = NOW - 2 * DAY_MS;
const stale = NOW - 30 * DAY_MS;

const offer = (name: string, pct: number, confirmedAt: number | null, endsAt = NOW + 3 * DAY_MS) => ({
  name,
  pct,
  confirmedAt,
  endsAt,
  rating: 4,
});

test("freshness window", () => {
  assert.equal(isFresh(fresh, NOW), true);
  assert.equal(isFresh(stale, NOW), false);
  assert.equal(isFresh(null, NOW), false);
  assert.equal(isFresh(NOW - 7 * DAY_MS, NOW), true);
  assert.equal(isFresh(NOW - 8 * DAY_MS, NOW), false);
});

test("rankOffers puts fresh offers above a deeper stale discount", () => {
  const ranked = rankOffers([offer("stale", 50, stale), offer("fresh", 10, fresh)], NOW);
  assert.deepEqual(
    ranked.map((entry) => entry.name),
    ["fresh", "stale"],
  );
});

test("rankOffers falls back to discount, then ending soonest, then rating", () => {
  const ranked = rankOffers(
    [
      { ...offer("small", 10, fresh), rating: 5 },
      { ...offer("deep", 40, fresh) },
      { ...offer("deep-later", 40, fresh, NOW + 9 * DAY_MS) },
    ],
    NOW,
  );
  assert.deepEqual(
    ranked.map((entry) => entry.name),
    ["deep", "deep-later", "small"],
  );
});

test("rankOffers does not mutate its input", () => {
  const input = [offer("a", 10, stale), offer("b", 20, fresh)];
  rankOffers(input, NOW);
  assert.deepEqual(
    input.map((entry) => entry.name),
    ["a", "b"],
  );
});

test("freshnessLabel reads like a person wrote it", () => {
  assert.equal(freshnessLabel(null, NOW), null);
  assert.equal(freshnessLabel(NOW, NOW), "price checked today");
  assert.equal(freshnessLabel(NOW - DAY_MS, NOW), "price checked yesterday");
  assert.equal(freshnessLabel(NOW - 3 * DAY_MS, NOW), "price checked 3 days ago");
  assert.equal(freshnessLabel(NOW - 31 * DAY_MS, NOW), "price checked a month ago");
  assert.equal(freshnessLabel(NOW - 95 * DAY_MS, NOW), "price checked 3 months ago");
});
