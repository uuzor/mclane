import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isApproved, shopStatus, visibleTo } from "./moderation.ts";

type Shop = Parameters<typeof visibleTo>[0];

function shop(fields: Record<string, unknown>): Shop {
  return { _id: "shop_1", slug: "s", name: "S", ...fields } as unknown as Shop;
}

describe("shopStatus", () => {
  it("treats rows written before moderation as pending", () => {
    assert.equal(shopStatus(shop({})), "pending");
  });

  it("returns the stored status", () => {
    assert.equal(shopStatus(shop({ status: "approved" })), "approved");
    assert.equal(shopStatus(shop({ status: "suspended" })), "suspended");
  });
});

describe("isApproved", () => {
  it("is true only for approved shops", () => {
    assert.equal(isApproved(shop({ status: "approved" })), true);
    for (const status of ["pending", "rejected", "suspended"]) {
      assert.equal(isApproved(shop({ status })), false);
    }
    assert.equal(isApproved(shop({})), false);
  });
});

describe("visibleTo", () => {
  it("shows approved shops to everyone, signed in or not", () => {
    const approved = shop({ status: "approved" });
    assert.equal(visibleTo(approved, null), true);
    assert.equal(visibleTo(approved, "user_1"), true);
  });

  it("hides an unapproved shop from the public and from other sellers", () => {
    const pending = shop({ status: "pending", ownerId: "user_1" });
    assert.equal(visibleTo(pending, null), false);
    assert.equal(visibleTo(pending, "user_2"), false);
  });

  it("lets the owner preview their own unapproved shop", () => {
    assert.equal(visibleTo(shop({ status: "pending", ownerId: "user_1" }), "user_1"), true);
    assert.equal(visibleTo(shop({ status: "rejected", ownerId: "user_1" }), "user_1"), true);
  });

  it("keeps shops without an owner private until approved", () => {
    assert.equal(visibleTo(shop({ status: "pending" }), "user_1"), false);
  });
});
