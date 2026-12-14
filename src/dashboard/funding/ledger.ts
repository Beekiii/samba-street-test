// The sums of the Finances tab: every transaction, and what came in and went out per month.
// Money in comes from the Funding tab by itself, money out is filled in here.
// Check them with: node --test src/dashboard/funding/ledger.test.ts
import { addMonths, everyEuro, formatDate, isDonor, payments, sum, type Expense, type Funding, type Gift } from "./numbers.ts";

/** What money can be spent on. The first three are the monthly budget on the website. */
export const COSTS = ["Head coach", "Tournaments", "Food and drinks", "Gear", "Bank and admin"];

/** Where money can come from. */
export const SOURCES = ["Monthly donors", "Sponsors", "Collections", "One-off gifts"];

export type Entry = {
  key: string;
  date: string;
  name: string;
  category: string;
  /** Above zero came in, below zero went out. */
  amount: number;
  gift?: Gift;
  expense?: Expense;
  correction?: string;
  /** The monthly donors are one line per month: these are the people in it. */
  people?: { date: string; gift: Gift; amount: number }[];
};

const kinds = { monthly: "Monthly donors", once: "One-off gifts", collection: "Collections" };
const categoryOf = (g: Gift) => (g.kind === "collection" ? "Collections" : g.route === "clubs" || g.route === "business" ? "Sponsors" : kinds[g.kind]);

/** Everything that really came in or went out, the newest first. */
export function entries(f: Funding, now: string): Entry[] {
  const paid = payments(f, now);
  const list = everyEuro(f, now)
    .filter((l) => l.date)
    .map((l): Entry => {
      const base = { key: l.key, date: l.date!, name: l.name || "No name yet", amount: l.amount };
      if (l.correction) return { ...base, category: l.amount < 0 ? "Bank and admin" : "Correction", correction: l.correction };
      if (!l.month) return { ...base, category: categoryOf(l.gift!), gift: l.gift };
      const people = paid.filter((p) => isDonor(p.gift) && p.date.startsWith(l.month!));
      return { ...base, category: "Monthly donors", people };
    });
  for (const e of f.expenses ?? []) {
    if (e.date <= now) list.push({ key: e.id, date: e.date, name: e.name || e.category, category: e.category, amount: -e.amount, expense: e });
  }
  return list.sort((a, b) => b.date.localeCompare(a.date));
}

export type Month = { key: string; in: number; out: number; net: number; bank: number; entries: Entry[] };

/** "2027-09" */
export const monthOf = (date: string) => date.slice(0, 7);
export const shift = (month: string, n: number) => monthOf(addMonths(`${month}-01`, n));
export const monthName = (month: string) => formatDate(`${month}-01`, { month: "long" });

/** One month, with what was in the bank at the end of it. */
export function month(list: Entry[], key: string): Month {
  const own = list.filter((e) => monthOf(e.date) === key);
  const came = sum(own.filter((e) => e.amount > 0), (e) => e.amount);
  const went = -sum(own.filter((e) => e.amount < 0), (e) => e.amount) || 0;
  const bank = sum(list.filter((e) => monthOf(e.date) <= key), (e) => e.amount);
  return { key, in: came, out: went, net: sum(own, (e) => e.amount), bank, entries: own };
}

/** The first month with a transaction, or this month. */
export const firstMonth = (list: Entry[], now: string) => monthOf(list.at(-1)?.date ?? now);

/** The twelve months in the chart: from the first month on, and later the last twelve. */
export function twelve(list: Entry[], now: string, chosen: string) {
  const first = firstMonth(list, now);
  const last = shift(monthOf(now), -11);
  let start = last > first ? last : first;
  if (chosen < start) start = chosen;
  return Array.from({ length: 12 }, (_, i) => month(list, shift(start, i)));
}

/** Round numbers for the lines behind the chart, from zero up. */
export function scale(amount: number) {
  const highest = Math.max(amount, 100);
  const size = 10 ** Math.floor(Math.log10(highest / 4));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * size).find((s) => highest <= s * 4)!;
  return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, i) => i * step);
}

/** The total of each category, the biggest first. */
export function byCategory(list: Entry[], side: "in" | "out") {
  const totals = new Map((side === "in" ? SOURCES : COSTS).map((c) => [c, 0]));
  for (const e of list) if (e.amount > 0 === (side === "in")) totals.set(e.category, sum([totals.get(e.category) ?? 0, Math.abs(e.amount)], (n) => n));
  return [...totals].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
}

export type Filter = { side: "" | "in" | "out"; category: string; search: string };

export function filtered(list: Entry[], { side, category, search }: Filter) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((e) => {
    if (side && e.amount > 0 !== (side === "in")) return false;
    if (category && e.category !== category) return false;
    const text = [e.name, e.category, formatDate(e.date, { day: "numeric", month: "long", year: "numeric" }), Math.abs(e.amount), ...(e.people ?? []).map((p) => p.gift.name)].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** Everything as a spreadsheet, the oldest first: every donor on their own line. Opens in Excel, Numbers and Google Sheets. */
export function spreadsheet(list: Entry[]) {
  const rows = list
    .flatMap((e) => e.people?.map((p) => ({ date: p.date, name: p.gift.name || "No name yet", category: e.category, amount: p.amount })) ?? [e])
    .sort((a, b) => a.date.localeCompare(b.date));
  const number = (n: number) => n.toFixed(2).replace(".", ",");
  const cell = (text: string) => `"${text.replace(/"/g, '""')}"`;
  let bank = 0;
  const lines = rows.map((r) => {
    bank = sum([bank, r.amount], (n) => n);
    return [r.date, r.amount > 0 ? "In" : "Out", cell(r.category), cell(r.name), number(r.amount), number(bank)].join(";");
  });
  return `﻿${["Date;In or out;Category;Description;Amount;In the bank", ...lines].join("\r\n")}\r\n`;
}
