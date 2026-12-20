import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCategory,
  parseConfirm,
  parseConsent,
  parseHours,
  parseItems,
  parseKind,
  parsePlace,
  nextStep,
  summary,
} from "../src/registration.js";

test("parseItems reads comma and newline lists", () => {
  assert.deepEqual(parseItems("rice 4500, beans 3200, plantain 1200"), [
    { name: "rice", price: 4500, unit: undefined },
    { name: "beans", price: 3200, unit: undefined },
    { name: "plantain", price: 1200, unit: undefined },
  ]);
  assert.deepEqual(parseItems("Rice - 4,500\nBeans: 3,200\nPlantain 1,200 per bunch"), [
    { name: "Rice", price: 4500, unit: undefined },
    { name: "Beans", price: 3200, unit: undefined },
    { name: "Plantain", price: 1200, unit: "bunch" },
  ]);
});

test("parseItems ignores lines without a price", () => {
  assert.deepEqual(parseItems("we sell rice and beans"), []);
  assert.deepEqual(parseItems(""), []);
});

test("parseHours understands am/pm, 24h and 24 hours", () => {
  assert.deepEqual(parseHours("8am to 7pm"), { open: 8, close: 19, label: "8am–7pm" });
  assert.deepEqual(parseHours("9:30am - 6:00pm"), { open: 9, close: 18, label: "9am–6pm" });
  assert.deepEqual(parseHours("open 24 hours"), { open: 0, close: 24, label: "24 hours" });
  assert.equal(parseHours("whenever"), null);
});

test("parseCategory and parseKind accept numbers and words", () => {
  assert.equal(parseCategory("2"), "grocery");
  assert.equal(parseCategory("we do fresh produce"), "grocery");
  assert.equal(parseCategory("bakery"), "bakery");
  assert.equal(parseCategory("spaceships"), null);
  assert.equal(parseKind("1"), "shop");
  assert.equal(parseKind("we are a wholesaler"), "supplier");
  assert.equal(parseKind("nope"), null);
});

test("parsePlace splits address, area and city", () => {
  const place = parsePlace("12 Commercial Ave, Yaba, Lagos");
  assert.equal(place.city, "lagos");
  assert.equal(place.neighborhood, "Yaba");
  assert.equal(place.address, "12 Commercial Ave, Yaba, Lagos");

  const unknown = parsePlace("5 Broad Street, Lagos Island");
  assert.equal(unknown.city, "lagos");
  assert.equal(unknown.neighborhood, "5 Broad Street");
});

test("parseConfirm separates publish from edit", () => {
  assert.equal(parseConfirm("PUBLISH"), "publish");
  assert.equal(parseConfirm("go live"), "publish");
  assert.equal(parseConfirm("edit"), "edit");
  assert.equal(parseConfirm("what?"), null);
});

test("parseConsent accepts yes variants only", () => {
  assert.equal(parseConsent("Yes please"), true);
  assert.equal(parseConsent("ok"), true);
  assert.equal(parseConsent("later"), false);
});

test("nextStep walks the script and stops at confirm", () => {
  assert.equal(nextStep("consent"), "name");
  assert.equal(nextStep("video"), "confirm");
  assert.equal(nextStep("confirm"), "confirm");
});

test("summary lists the shop, hours and item count", () => {
  const text = summary(
    {
      name: "Nkechi Fresh Produce",
      kind: "shop",
      category: "grocery",
      place: { address: "12 Commercial Ave, Yaba, Lagos" },
      hours: { label: "8am–7pm" },
    },
    3,
  );
  assert.match(text, /Nkechi Fresh Produce/);
  assert.match(text, /8am–7pm/);
  assert.match(text, /3 items/);
});
