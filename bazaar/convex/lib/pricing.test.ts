import test from "node:test";
import assert from "node:assert/strict";

import {
  bestDealFor,
  dealApplies,
  dealCoversItem,
  dealLive,
  dealPrice,
  priceFor,
  redemptionsLeft,
  type PricingDeal,
} from "./pricing.ts";

const now = Date.UTC(2026, 11, 20, 12);

const deal = (over: Partial<PricingDeal> = {}): PricingDeal => ({
  pct: 20,
  startsAt: now - 60_000,
  endsAt: now + 60_000,
  active: true,
  ...over,
});

test("a deal only sells inside its window", () => {
  assert.equal(dealLive(deal(), now), true);
  assert.equal(dealLive(deal({ startsAt: now + 1 }), now), false);
  assert.equal(dealLive(deal({ endsAt: now }), now), false);
  assert.equal(dealLive(deal({ active: false }), now), false);
});

test("a capped deal closes itself when the redemptions run out", () => {
  assert.equal(dealLive(deal({ redemptionLimit: 5, redeemed: 4 }), now), true);
  assert.equal(dealLive(deal({ redemptionLimit: 5, redeemed: 5 }), now), false);
  assert.equal(dealLive(deal({ redemptionLimit: 5 }), now), true);
  assert.equal(redemptionsLeft({ redemptionLimit: 5, redeemed: 2, pct: 1, startsAt: 0, endsAt: 1, active: true }), 3);
  assert.equal(redemptionsLeft(deal()), null);
});

test("item-scoped deals ignore items they do not list", () => {
  const scoped = deal({ scope: "items", itemIds: ["a", "b"] });
  assert.equal(dealCoversItem(scoped, "a"), true);
  assert.equal(dealCoversItem(scoped, "c"), false);
  assert.equal(dealCoversItem(scoped, null), false);
  assert.equal(dealCoversItem(deal({ itemIds: ["a"] }), "c"), true, "shop scope covers everything");
  assert.equal(dealCoversItem(deal({ scope: "items", itemIds: [] }), "a"), false);
});

test("minimum quantity gates the discount", () => {
  const three = deal({ minQty: 3 });
  assert.equal(dealApplies(three, { itemId: null, qty: 2 }, now), false);
  assert.equal(dealApplies(three, { itemId: null, qty: 3 }, now), true);
  assert.equal(dealApplies(deal(), { itemId: null, qty: 1 }, now), true);
});

test("the best qualifying deal wins, not the first one listed", () => {
  const small = deal({ pct: 10 });
  const big = deal({ pct: 35 });
  const expired = deal({ pct: 60, endsAt: now - 1 });
  assert.equal(bestDealFor([small, big, expired], { itemId: null, qty: 1 }, now)?.pct, 35);
  assert.equal(bestDealFor([expired], { itemId: null, qty: 1 }, now), null);
});

test("prices round to whole units and never go free", () => {
  assert.equal(dealPrice(9500, 15), 8075);
  assert.equal(dealPrice(999, 33), 669);
  assert.equal(dealPrice(1, 90), 1);
  assert.equal(dealPrice(100, 0), 100);
});

test("priceFor reports the deal it used so the booking can lock it", () => {
  const result = priceFor(9500, [deal({ pct: 15, minQty: 2 })], { itemId: "ankara", qty: 2 }, now);
  assert.equal(result.price, 8075);
  assert.equal(result.deal?.pct, 15);

  const noDeal = priceFor(9500, [deal({ pct: 15, minQty: 2 })], { itemId: "ankara", qty: 1 }, now);
  assert.equal(noDeal.price, 9500);
  assert.equal(noDeal.deal, null);
});
