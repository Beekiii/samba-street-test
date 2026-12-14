// Checks the sums of the Finances tab, with made-up names and amounts.
// Run: node --test src/dashboard/funding/ledger.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { byCategory, entries, filtered, month, scale, spreadsheet, twelve } from "./ledger.ts";
import { numbers, type Funding, type Gift } from "./numbers.ts";

const gift = (g: Partial<Gift>): Gift => ({ id: "g", name: "Someone", route: "parents", contact: null, kind: "monthly", amount: 10, yes: "2027-01-01", from: null, ...g });
const f: Funding = {
  rev: 1, name: "Test",
  plan: { donors: 10, gift: 10, pays: [{ name: "Coach", amount: 800 }, { name: "Tournament", amount: 200 }], half: "2027-03-01", kickoff: "2027-04-06" },
  opening: [], contacts: [],
  gifts: [
    gift({ id: "a", name: "Anna", from: "2027-01-31" }),
    gift({ id: "b", name: "Bram", from: "2027-02-05", amount: 12.5 }),
    gift({ id: "c", name: "Club", route: "clubs", kind: "once", amount: 500, from: "2027-02-10" }),
    gift({ id: "d", name: "Later", kind: "once", amount: 99 }), // promised
  ],
  corrections: [{ id: "x", date: "2027-02-12", amount: -2.35 }],
  expenses: [
    { id: "1", date: "2027-02-20", name: "Balls", category: "Gear", amount: 100.1 },
    { id: "2", date: "2027-03-02", name: "", category: "Head coach", amount: 210 },
    { id: "3", date: "2027-12-01", name: "Not yet", category: "Gear", amount: 5 },
  ],
};
const now = "2027-03-10";

test("every month adds up to what's in the bank", () => {
  const list = entries(f, now);
  const feb = month(list, "2027-02");
  assert.deepEqual([feb.in, feb.out, feb.net, feb.bank], [522.5, 102.45, 420.05, 430.05]);
  assert.deepEqual(feb.entries.map((e) => e.category), ["Monthly donors", "Gear", "Bank and admin", "Sponsors"]);
  assert.equal(month(list, "2027-03").bank, numbers(f, now).bank);
  assert.equal(list.find((e) => e.people?.length === 2)?.name, "2 monthly donors");
  assert.equal(list.some((e) => e.name === "Later" || e.name === "Not yet"), false);
});

test("paying the coach keeps counting towards the goal, other costs don't", () => {
  const n = numbers(f, now);
  assert.equal(n.saved, Math.round((n.bank + 210) * 100) / 100);
  assert.equal(n.otherCosts, 100.1);
  assert.equal(numbers({ ...f, expenses: undefined }, now).saved, numbers({ ...f, expenses: undefined }, now).bank);
});

test("the chart starts in the first month and later shows the last twelve", () => {
  const list = entries(f, now);
  const keys = (today: string, chosen = today.slice(0, 7)) => { const m = twelve(entries(f, today), today, chosen); return [m[0].key, m[11].key]; };
  assert.deepEqual(keys(now), ["2027-01", "2027-12"]);
  assert.deepEqual(keys("2028-05-01"), ["2027-06", "2028-05"]);
  assert.deepEqual(keys("2028-05-01", "2027-02"), ["2027-02", "2028-01"]);
  assert.equal(twelve([], now, "2027-03")[0].key, "2027-03");
  assert.equal(month(list, "2026-12").bank, 0);
});

test("round lines in the chart", () => {
  assert.deepEqual(scale(935), [0, 250, 500, 750, 1000]);
  assert.deepEqual(scale(0), [0, 25, 50, 75, 100]);
  for (const n of [3, 20, 21, 99, 401, 1620, 12345]) { const s = scale(n); assert.ok(s.at(-1)! >= n && s.length >= 2 && s.length <= 5, `${n}: ${s}`); }
});

test("filters, categories and the spreadsheet", () => {
  const list = entries(f, now);
  const find = (x: object) => filtered(list, { side: "", category: "", search: "", ...x }).length;
  assert.deepEqual([find({}), find({ side: "out" }), find({ category: "Gear" }), find({ search: "bram" }), find({ search: "february gear" })], [7, 3, 1, 2, 1]);
  assert.deepEqual(byCategory(list, "out")[0], { name: "Head coach", amount: 210 });
  const csv = spreadsheet(list).trim().split("\r\n");
  assert.equal(csv.length, 9);
  assert.equal(csv.at(-1)!.split(";").at(-1), numbers(f, now).bank.toFixed(2).replace(".", ","));
});
