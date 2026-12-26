import test from "node:test";
import assert from "node:assert/strict";

import { dialCodeForCity, formatWaId, waIdFromContact } from "./phone.ts";

test("a local Nigerian number gains the country code", () => {
  assert.equal(waIdFromContact("0803 111 2222"), "2348031112222");
  assert.equal(waIdFromContact("0803-111-2222"), "2348031112222");
  assert.equal(waIdFromContact("(0803) 111 2222"), "2348031112222");
});

test("numbers without a trunk zero still land in the right country", () => {
  assert.equal(waIdFromContact("803 111 2222"), "2348031112222");
  assert.equal(waIdFromContact("0791 112 3456", "44"), "447911123456");
});

test("an international number is left alone", () => {
  assert.equal(waIdFromContact("+234 803 111 2222"), "2348031112222");
  assert.equal(waIdFromContact("+44 7911 123456", "44"), "447911123456");
  assert.equal(waIdFromContact("002348031112222"), "2348031112222");
});

test("junk and short input is refused rather than guessed", () => {
  assert.equal(waIdFromContact(""), null);
  assert.equal(waIdFromContact(undefined), null);
  assert.equal(waIdFromContact("12345"), null);
  assert.equal(waIdFromContact("call me maybe"), null);
});

test("cities pick their dialling code", () => {
  assert.equal(dialCodeForCity("Lagos"), "234");
  assert.equal(dialCodeForCity("Accra"), "233");
  assert.equal(dialCodeForCity("Nairobi"), "254");
  assert.equal(dialCodeForCity("London"), "44");
  assert.equal(dialCodeForCity("unknown"), "234");
});

test("wa ids format for the seller's eye", () => {
  assert.equal(formatWaId("2348031112222"), "+234 803 111 2222");
  assert.equal(waIdFromContact(formatWaId("2348031112222")), "2348031112222");
});
