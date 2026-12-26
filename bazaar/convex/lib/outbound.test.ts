import test from "node:test";
import assert from "node:assert/strict";

import { moneyFor, quoteBody, replyBody, statusBody } from "./outbound.ts";

test("money follows the shop's currency", () => {
  assert.equal(moneyFor("lagos", 8075), "₦8,075");
  assert.equal(moneyFor("Accra", 1200), "GH₵1,200");
  assert.equal(moneyFor("nairobi", 950), "KSh 950");
  assert.equal(moneyFor("london", 12.4), "£12");
  assert.equal(moneyFor("unknown", 5), "₦5");
});

test("a quote carries the item, the quantity and the total", () => {
  const body = quoteBody({
    shopName: "Adeola Fabrics",
    itemName: "ankara",
    qty: 2,
    amount: 9500,
    city: "lagos",
    note: "Pick up before 6pm",
  });
  assert.match(body, /^Adeola Fabrics: your quote for 2 × ankara is ₦19,000\./);
  assert.match(body, /Pick up before 6pm/);
  assert.match(body, /Bookings/);
});

test("a reply is the seller's words with the shop name in front", () => {
  assert.equal(replyBody("Adeola Fabrics", "  We open at 9  "), "Adeola Fabrics: We open at 9");
});

test("status notices say what happened, and a decline says why", () => {
  const confirmed = statusBody({
    shopName: "Adeola Fabrics",
    itemName: "ankara",
    qty: 2,
    status: "confirmed",
    city: "lagos",
    amount: 9500,
  });
  assert.match(confirmed, /2 × ankara is confirmed at ₦19,000/);

  const declined = statusBody({
    shopName: "Adeola Fabrics",
    itemName: "lace",
    qty: 1,
    status: "declined",
    city: "lagos",
    reason: "The truck came late",
  });
  assert.match(declined, /1 × lace is not available right now\. The truck came late/);

  const done = statusBody({
    shopName: "Adeola Fabrics",
    itemName: "ankara",
    qty: 1,
    status: "completed",
    city: "lagos",
  });
  assert.match(done, /picked up/);
});
