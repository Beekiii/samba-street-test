import { test } from "node:test";
import assert from "node:assert/strict";
import { readOrder, reference, sessionParams, type Order } from "./order.ts";

const form = (fields: Record<string, string>) => new URLSearchParams(fields);
const settings = { site: "https://sambastreet.charity", products: { once: "prod_once", monthly: "prod_month", seat: "prod_seat" } };

test("donate box: a fixed monthly amount", () => {
  assert.deepEqual(readOrder(form({ freq: "monthly", amount: "25", email: " Me@Example.com " })), {
    kind: "monthly",
    cents: 2500,
    email: "me@example.com",
  });
});

test("donate box: Other takes the typed amount, also with a comma", () => {
  assert.deepEqual(readOrder(form({ freq: "monthly", amount: "other", own: "17,50", email: "a@b.nl" })), {
    kind: "monthly",
    cents: 1750,
    email: "a@b.nl",
  });
  assert.equal((readOrder(form({ freq: "once", amount: "other", own: "40", email: "a@b.nl" })) as Order).kind, "once");
});

test("wrong amounts and emails are refused", () => {
  assert.equal(readOrder(form({ freq: "once", amount: "other", own: "0.5", email: "a@b.nl" })), "amount");
  assert.equal(readOrder(form({ freq: "once", amount: "other", own: "", email: "a@b.nl" })), "amount");
  assert.equal(readOrder(form({ freq: "once", amount: "abc", email: "a@b.nl" })), "amount");
  assert.equal(readOrder(form({ freq: "once", amount: "20000", email: "a@b.nl" })), "amount");
  assert.equal(readOrder(form({ freq: "once", amount: "10", email: "not an email" })), "email");
  assert.equal(readOrder(form({ kind: "board", amount: "10", email: "a@b.nl" })), "kind");
});

test("season ticket: seat, name and at least €10", () => {
  const order = readOrder(form({ kind: "seat", seat: "12", name: "Zoë", amount: "own", own: "15", email: "a@b.nl" }));
  assert.deepEqual(order, { kind: "seat", cents: 1500, email: "a@b.nl", seat: 12, name: "Zoë" });
  assert.equal(readOrder(form({ kind: "seat", seat: "12", name: "Zoë", amount: "own", own: "5", email: "a@b.nl" })), "amount");
  assert.equal(readOrder(form({ kind: "seat", seat: "41", name: "Zoë", amount: "10", email: "a@b.nl" })), "seat");
  assert.equal(readOrder(form({ kind: "seat", seat: "3", name: "", amount: "10", email: "a@b.nl" })), "name");
  assert.equal(readOrder(form({ kind: "seat", seat: "3", name: "Far too long name", amount: "10", email: "a@b.nl" })), "name");
  assert.equal(reference(order as Order), "seat-12-Zoe");
});

test("a monthly gift for someone new", () => {
  const p = sessionParams({ kind: "monthly", cents: 1750, email: "a@b.nl" }, settings);
  assert.equal(p.mode, "subscription");
  assert.equal(p.customer_email, "a@b.nl");
  assert.equal(p.customer, undefined);
  assert.equal(p["line_items[0][price_data][unit_amount]"], "1750");
  assert.equal(p["line_items[0][price_data][recurring][interval]"], "month");
  assert.equal(p["line_items[0][price_data][product]"], "prod_month");
  assert.deepEqual([p["allowed_payment_method_types[0]"], p["allowed_payment_method_types[1]"], p["allowed_payment_method_types[2]"]], ["card", "ideal", "sepa_debit"]);
  assert.equal(p.customer_creation, undefined);
  assert.equal(p.success_url, "https://sambastreet.charity/donate/thank-you/");
});

test("a one-off gift from someone who already gives goes on the same customer", () => {
  const p = sessionParams({ kind: "once", cents: 2500, email: "a@b.nl" }, settings, "cus_123");
  assert.equal(p.mode, "payment");
  assert.equal(p.customer, "cus_123");
  assert.equal(p.customer_email, undefined);
  assert.equal(p.customer_creation, undefined);
  assert.equal(p.submit_type, "donate");
  assert.equal(p["invoice_creation[enabled]"], "true");
  assert.equal(p["allowed_payment_method_types[2]"], "bancontact");
  assert.equal(p["line_items[0][price_data][recurring][interval]"], undefined);
});

test("a season ticket carries its seat and comes back to #seat", () => {
  const p = sessionParams({ kind: "seat", cents: 1000, email: "a@b.nl", seat: 7, name: "Vince" }, settings);
  assert.equal(p.client_reference_id, "seat-7-Vince");
  assert.equal(p["subscription_data[metadata][seat]"], "7");
  assert.equal(p.success_url, "https://sambastreet.charity/donate/thank-you/#seat");
  assert.equal(p.cancel_url, "https://sambastreet.charity/#stand");
  assert.equal(p["line_items[0][price_data][product]"], "prod_seat");
});
