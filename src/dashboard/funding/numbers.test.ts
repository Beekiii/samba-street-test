// Checks the sums of the funding dashboard, with made-up names and amounts.
// Run: node --test src/dashboard/funding/numbers.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addMonths, changeAmount, dayName, eur, everyEuro, friday, isLocked, numbers, parseAmount, parseJoined, payments,
  resumeGift, stopGift,
  type Contact, type Funding, type Gift,
} from "./numbers.ts";

const gift = (g: Partial<Gift>): Gift => ({
  id: "g", name: "Someone", route: "network", contact: null, kind: "monthly", amount: 10, yes: "2027-01-01", from: null, ...g,
});
const contact = (c: Partial<Contact>): Contact => ({
  id: "c", name: "Someone", route: "network", stage: 1, turn: null, next: "", due: null, since: null, ...c,
});
const funding = (f: Partial<Funding> = {}): Funding => ({
  rev: 1,
  name: "Test",
  plan: { donors: 10, gift: 10, pays: [{ name: "Coach", amount: 800 }, { name: "Tournament", amount: 200 }], half: "2027-03-01", kickoff: "2027-04-06" },
  opening: [
    { id: "registration", name: "Registration", turn: "them", next: "Registers", done: "2026-12-29" },
    { id: "bank", name: "Bank account", turn: "us", next: "Open it", done: null },
  ],
  contacts: [],
  gifts: [],
  corrections: [],
  ...f,
});

test("monthly gifts repeat by themselves, also from the 31st", () => {
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonths("2027-01-31", 2), "2027-03-31");
  assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
  const dates = payments(funding({ gifts: [gift({ from: "2027-01-31" })] }), "2027-04-06").map((p) => p.date);
  assert.deepEqual(dates, ["2027-01-31", "2027-02-28", "2027-03-31"]);
});

test("the bank now, on the halfway day and at kick-off", () => {
  const f = funding({
    gifts: [
      gift({ id: "a", from: "2027-02-01", amount: 25 }),
      gift({ id: "b", from: null, amount: 10 }), // said yes, doesn't count yet
      gift({ id: "c", kind: "once", route: "clubs", from: "2027-02-10", amount: 165 }),
      gift({ id: "d", kind: "once", from: null, amount: 100 }), // promised
    ],
    corrections: [{ id: "x", date: "2027-02-12", amount: -2.35 }],
  });
  const n = numbers(f, "2027-02-22");
  assert.deepEqual([n.supporters, n.sponsors, n.corrections, n.bank], [25, 165, -2.35, 187.65]);
  assert.deepEqual([n.onHalf, n.onKickoff, n.toFind], [212.65, 237.65, 762.35]);
  assert.deepEqual([n.goal, n.half, n.promised], [1000, 500, 100]);
  assert.deepEqual([n.paying.length, n.saidYes.length, n.left], [1, 1, 8]);
  // Looking back later, the amount of 1 March is still what it was on that day.
  assert.equal(numbers(f, "2027-03-20").onHalf, 212.65);
  assert.equal(numbers(f, "2027-03-20").beforeHalf, false);
});

test("stopping and changing an amount leave the past alone", () => {
  const g = gift({ from: "2027-01-10" });
  const f = funding({ gifts: [g] });
  assert.equal(numbers(f, "2027-03-15").bank, 30);
  changeAmount(g, 25, "2027-03-15");
  assert.equal(numbers(f, "2027-03-15").bank, 30);
  assert.equal(numbers(f, "2027-04-10").bank, 55);
  stopGift(g, "2027-04-21");
  assert.equal(numbers(f, "2027-04-21").paying.length, 0);
  const n = numbers(f, "2027-07-01");
  assert.deepEqual([n.bank, n.paying.length, n.total.supporters.everyMonth], [55, 0, 0]);
  assert.equal(n.routes[0].yes, 1); // they did say yes
  // Back on 1 July: May and June were never paid.
  resumeGift(g, "2027-07-01");
  assert.deepEqual([numbers(f, "2027-07-01").bank, numbers(f, "2027-07-01").paying.length], [55, 1]);
  assert.equal(numbers(f, "2027-07-10").bank, 80);
});

test("parents are counted as people, clubs and businesses as one", () => {
  const f = funding({
    contacts: [
      contact({ id: "p", route: "parents", stage: 4, asked: 12, no: 5 }),
      contact({ id: "q", route: "parents", stage: 4, asked: 0, no: 1 }), // forgot to fill in how many were asked
      contact({ id: "s", route: "business", stage: 4 }),
      contact({ id: "t", route: "business", stage: 2 }),
      contact({ id: "u", route: "business", stage: 0 }),
      contact({ id: "v", route: "business", stage: 3, captain: true }), // the gear doesn't count
      contact({ id: "w", route: "network", stage: "out" }),
    ],
    gifts: [
      gift({ id: "1", route: "parents", contact: "p" }),
      gift({ id: "2", route: "parents", contact: "p" }),
      gift({ id: "3", route: "parents", contact: "q" }),
      gift({ id: "4", kind: "once", asked: true }),
      gift({ id: "5", kind: "once" }), // came by itself
    ],
  });
  const n = numbers(f, "2027-02-22");
  const row = (id: string) => { const r = n.routes.find((x) => x.id === id)!; return [r.asked, r.yes, r.thinking, r.no]; };
  assert.deepEqual(row("parents"), [14, 3, 5, 6]);
  assert.deepEqual(row("business"), [2, 1, 1, 0]);
  assert.deepEqual(row("network"), [2, 1, 0, 1]);
  assert.deepEqual(row("door"), [0, 0, 0, 0]);
  assert.equal(n.askParents, Math.ceil(7 / (3 / 14)));
});

test("whose ball it is", () => {
  const f = funding({
    contacts: [
      contact({ id: "old", turn: "us", since: "2027-02-12" }),
      contact({ id: "soon", turn: "us", due: "2027-02-25", since: "2027-02-20" }),
      contact({ id: "late", turn: "us", due: "2027-02-20", since: "2027-02-01" }),
      contact({ id: "far", turn: "us", due: "2027-03-20" }),
      contact({ id: "theirs", turn: "them", due: "2027-02-23", since: "2027-02-16" }),
      contact({ id: "back", turn: "them", due: "2027-02-22", since: "2027-02-15" }),
      contact({ id: "gone", turn: "us", stage: "out" }),
    ],
  });
  const n = numbers(f, "2027-02-22");
  // The bank account is the current step, so it's in the list as well.
  assert.deepEqual(n.us.map((b) => b.id), ["old", "late", "back", "bank", "soon"]);
  assert.deepEqual(n.later.map((b) => b.id), ["far"]);
  assert.deepEqual(n.them.map((b) => b.id), ["theirs"]);
  assert.deepEqual(n.us.filter((b) => b.back).map((b) => b.id), ["back"]);
});

test("businesses wait for the registration, the captain doesn't", () => {
  const f = funding();
  f.opening[0].done = null;
  assert.equal(isLocked(f, contact({ route: "business" })), true);
  assert.equal(isLocked(f, contact({ route: "business", captain: true })), false);
  assert.equal(isLocked(f, contact({ route: "clubs" })), false);
  assert.equal(isLocked(funding(), contact({ route: "business" })), false);
});

test("every euro adds up to the bank", () => {
  const f = funding({
    gifts: [
      gift({ id: "a", from: "2027-01-15" }), gift({ id: "b", from: "2027-02-03", amount: 25 }),
      gift({ id: "c", route: "business", from: "2027-02-01", amount: 50 }),
      gift({ id: "d", kind: "once", from: null, amount: 100 }),
    ],
    corrections: [{ id: "x", date: "2027-02-20", amount: -1.1 }],
  });
  const lines = everyEuro(f, "2027-02-22");
  assert.deepEqual(lines.map((l) => [l.name, l.amount]), [
    ["Someone", 100], ["Costs and corrections", -1.1], ["2 monthly donors", 35], ["Someone", 50], ["1 monthly donor", 10],
  ]);
  const inBank = lines.filter((l) => l.date).reduce((n, l) => n + l.amount, 0);
  assert.equal(Math.round(inBank * 100) / 100, numbers(f, "2027-02-22").bank);
});

test("reading names and amounts", () => {
  assert.deepEqual(parseJoined("Sanne 25\n\n  Joris  \nFleur €7,50\nDaan de Vries: 5\n3", 10), [
    { name: "Sanne", amount: 25 }, { name: "Joris", amount: 10 }, { name: "Fleur", amount: 7.5 }, { name: "Daan de Vries", amount: 5 },
    { name: "", amount: 10 }, { name: "", amount: 10 }, { name: "", amount: 10 },
  ]);
  assert.deepEqual(["12,50", "€ 12", "1,250", "1.250", "1.250,50", "0", "-5", "ten", ""].map(parseAmount), [12.5, 12, 1250, 1250, 1250.5, null, null, null, null]);
});

test("dates and euros in words", () => {
  const now = "2026-12-13"; // a Sunday
  assert.deepEqual(
    ["2026-12-10", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2027-01-04"].map((d) => dayName(d, now)),
    ["3 days late", "1 day late", "Today", "Tomorrow", "Tuesday", "4 January"],
  );
  assert.deepEqual(["2026-12-13", "2026-12-16", "2026-12-18", "2026-12-19"].map(friday), ["2026-12-18", "2026-12-18", "2026-12-18", "2026-12-25"]);
  assert.deepEqual([eur(1250), eur(0), eur(-2.35, true), eur(12.5, true), eur(12, true)], ["€1,250", "€0", "−€2.35", "€12.50", "€12"]);
});
