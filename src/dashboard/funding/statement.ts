// The Finances tab: one month as a score with the chart of the year, and every transaction below
// it. It only shows; the sums are in ledger.ts.
import { MONTHLY_BUDGET } from "../../site";
import { byCategory, filtered, firstMonth, month, monthName, monthOf, scale, shift, twelve, type Entry, type Filter } from "./ledger";
import { eur, formatDate, sum, type Funding } from "./numbers";
import { esc } from "./pitch";

const dot = '<span class="dot">.</span>';
const key = (side: "in" | "out") => `<i class="k ${side}"></i>`;
const short = (date: string) => `${Number(date.slice(8))} ${monthName(monthOf(date)).slice(0, 3)}`;
const signed = (n: number) => `${n > 0 ? "+" : ""}${eur(n, true)}`;
const BUDGET = sum(MONTHLY_BUDGET, (b) => b.amount);

/** What the tab is showing right now. */
export type View = {
  month: string;
  filter: Filter;
  /** Months that were opened or closed by hand. */
  open: Record<string, boolean>;
  /** The line with monthly donors that shows its names. */
  people: string | null;
};

const name = (e: Entry, v: View) => {
  const text = esc(e.name);
  if (e.expense) return `<button type="button" data-expense="${e.expense.id}">${text}</button>`;
  if (e.gift) return `<button type="button" data-gift="${e.gift.id}">${text}</button>`;
  if (e.people) return `<button type="button" class="more-names" data-people="${e.key}" aria-expanded="${v.people === e.key}">${text}</button>`;
  return `${text} <button type="button" class="undo" data-correction="${e.correction}">Remove</button>`;
};
const names = (e: Entry) =>
  `<div class="names">${e.people!.map((p) => `<button type="button" data-gift="${p.gift.id}">${esc(p.gift.name || "No name yet")} <span>${eur(p.amount, true)}</span></button>`).join("")}</div>`;

// ---------- One month ----------

export function score(list: Entry[], now: string, v: View) {
  const m = month(list, v.month);
  const current = v.month === monthOf(now);
  const bank = sum(list, (e) => e.amount);
  const year = v.month.slice(0, 4) === now.slice(0, 4) ? "" : ` ${v.month.slice(0, 4)}`;
  const prev = shift(v.month, -1);
  const next = shift(v.month, 1);
  return `<div>
      <p class="months">${prev >= firstMonth(list, now) ? `<button type="button" data-month="${prev}" aria-label="Back to ${monthName(prev)}">‹ ${monthName(prev)}</button>` : ""}<b>${monthName(v.month)}${year}${current ? ", so far" : ""}</b>${current ? "" : `<button type="button" data-month="${next}" aria-label="On to ${monthName(next)}">${monthName(next)} ›</button>`}</p>
      <h1 class="score num">${list.length ? `<span>${eur(m.in)}<small>${key("in")}in</small></span><em>–</em><span>${eur(m.out)}${dot}<small>${key("out")}out</small></span>` : `<span>Nil</span><em>–</em><span>nil${dot}</span>`}</h1>
    </div>
    <div class="figs num">
      <div><b>${signed(Math.round(m.net))}</b><span>${current ? "this month" : `in ${monthName(v.month)}`}</span></div>
      <div><b>${eur(current ? bank : m.bank)}</b><span>in the bank${current ? "" : `, end of ${monthName(v.month)}`}</span></div>
      <div><b>${(Math.max(0, current ? bank : m.bank) / BUDGET).toFixed(1)} months</b><span>covered, at ${eur(BUDGET)} a month</span></div>
    </div>`;
}

export function chart(list: Entry[], now: string, v: View) {
  const months = twelve(list, now, v.month);
  const lines = scale(Math.max(...months.flatMap((m) => [m.in, m.out])));
  const top = lines.at(-1)!;
  const column = (m: (typeof months)[number], i: number) => {
    const future = m.key > monthOf(now);
    const label = `<b>${monthName(m.key).slice(0, 3)}${i === 0 || m.key.endsWith("-01") ? ` <span>${m.key.slice(0, 4)}</span>` : ""}</b>`;
    if (future) return `<div class="month future"><div class="bars"></div>${label}<small>–</small></div>`;
    const bar = (side: "in" | "out", n: number) => `<i class="${side}" style="height:${(n / top) * 100}%"></i>`;
    return `<button type="button" class="month" data-month="${m.key}" aria-pressed="${m.key === v.month}" aria-label="${monthName(m.key)}: ${eur(m.in)} in, ${eur(m.out)} out">
        <span class="bars">${m.in ? bar("in", m.in) : ""}${m.out ? bar("out", m.out) : ""}</span>${label}<small>${m.entries.length ? signed(Math.round(m.net)) : "–"}</small>
        <span class="tip">${key("in")}${eur(m.in, true)} in<br>${key("out")}${eur(m.out, true)} out<br>${eur(m.bank, true)} in the bank</span></button>`;
  };
  return `<div class="grid" aria-hidden="true">${lines.map((n) => `<p style="bottom:${(n / top) * 100}%"><span>${eur(n)}</span></p>`).join("")}</div>${months.map(column).join("")}`;
}

/** Some costs don't come every month. */
const EVERY: Record<string, [times: number, text: string]> = { Tournaments: [2, "every two months"] };

export function sides(f: Funding, list: Entry[], v: View) {
  const m = month(list, v.month);
  const table = (side: "in" | "out") => {
    const own = m.entries.filter((e) => e.amount > 0 === (side === "in"));
    if (!own.length) return `<p class="nothing">${side === "in" ? "Nothing came in." : "Nothing went out."}</p>`;
    return `<table class="num">${own.map((e) => `<tr><td>${short(e.date)}</td><td>${name(e, { ...v, people: null })}</td><td>${eur(Math.abs(e.amount), true)}</td></tr>`).join("")}</table>`;
  };
  const started = v.month >= monthOf(f.plan.kickoff);
  const budget = MONTHLY_BUDGET.map((b) => {
    const [times, text] = EVERY[b.item] ?? [1, ""];
    const spent = -sum(m.entries.filter((e) => e.category === b.item), (e) => e.amount) || 0;
    return `<li><p><span>${b.item}${text ? ` <small>${text}</small>` : ""}</span><span>${eur(spent)} <small>of ${eur(b.amount * times)}</small></span></p>${meter(spent / (b.amount * times), "out")}</li>`;
  });
  return `<div><h2 class="mid">In</h2><p class="sum num">${eur(m.in, true)}</p>${table("in")}<p class="add"><button type="button" class="btn-line" data-do="money">Money in</button></p></div>
    <div><h2 class="mid">Out</h2><p class="sum num">${eur(m.out, true)}</p>${table("out")}<p class="add"><button type="button" class="btn" data-do="expense">Money out</button></p></div>
    <div><h2 class="mid">Against the budget</h2><p class="sum">${monthName(v.month)}</p>${started ? `<ul class="meters num">${budget.join("")}</ul>` : `<p class="nothing">The budget of ${eur(BUDGET)} a month starts in ${monthName(monthOf(f.plan.kickoff))}, when the season kicks off.</p>`}</div>`;
}

const meter = (share: number, side: "in" | "out") => `<div class="meter"><i class="${side}" style="width:${Math.min(1, Math.max(0, share)) * 100}%"></i></div>`;

// ---------- Every transaction ----------

export function allTransactions(list: Entry[], now: string, v: View) {
  const { side, category, search } = v.filter;
  const tab = (value: string, text: string) => `<button type="button" data-side="${value}" aria-pressed="${side === value}">${text}</button>`;
  const used = [...new Set(list.map((e) => e.category))].sort((a, b) => a.localeCompare(b));
  return `<div class="bar"><h2 class="big">Every transaction${dot}</h2>${list.length ? '<p><button type="button" class="btn-line" data-do="download">Download as a spreadsheet</button></p>' : ""}</div>
    <div class="ledger"><div>
      <p class="filter">${tab("", "Everything")}${tab("in", "Money in")}${tab("out", "Money out")}
        <select data-filter="category" aria-label="Category"><option value="">All categories</option>${used.map((c) => `<option ${c === category ? "selected" : ""}>${c}</option>`).join("")}</select>
        <input type="search" name="search" data-filter="search" value="${esc(search)}" placeholder="Search" aria-label="Search" autocomplete="off"></p>
      <div id="found">${found(list, now, v)}</div></div>
      <aside class="num">${totals(list, "out", "Where it went")}${totals(list, "in", "Where it came from")}</aside></div>`;
}

function totals(list: Entry[], side: "in" | "out", title: string) {
  const rows = byCategory(list, side);
  return `<h3 class="mid">${title}</h3><ul class="meters">${rows.map((r) => `<li><p><span>${r.name}</span><span>${eur(r.amount)}</span></p>${meter(r.amount / (rows[0].amount || 1), side)}</li>`).join("")}</ul>`;
}

/** The list itself, per month. While you filter or search, every month is open. */
export function found(list: Entry[], now: string, v: View) {
  const { side, category, search } = v.filter;
  const filtering = !!(side || category || search.trim());
  const shown = filtering ? filtered(list, v.filter) : list;
  if (filtering && !shown.length) return `<p class="nothing">Nothing found.</p>`;
  // This month is always there, also when nothing happened yet.
  const keys = [...new Set([...(filtering ? [] : [monthOf(now)]), ...shown.map((e) => monthOf(e.date))])];
  const years = new Set(list.map((e) => e.date.slice(0, 4))).size > 1;
  return `<table class="all num"><colgroup><col style="width:84px"><col><col style="width:27%"><col style="width:120px"></colgroup>${keys.map((k, i) => {
    const m = month(shown, k);
    const open = filtering || (v.open[k] ?? i < 2);
    const title = `${monthName(k)}${years ? ` ${k.slice(0, 4)}` : ""}`;
    return `<tbody><tr class="head"><th colspan="2" scope="rowgroup">${filtering ? title : `<button type="button" data-fold="${k}" aria-expanded="${open}">${title}</button>`}</th>
      <td>${m.in || !filtering ? `<span>${key("in")}${eur(m.in, true)} in</span>` : ""}${m.out || !filtering ? `<span>${key("out")}${eur(m.out, true)} out</span>` : ""}</td><td>${filtering ? signed(m.net) : eur(m.bank, true)}</td></tr>
      ${open && !m.entries.length ? `<tr><td colspan="4" class="none">${list.length ? "Nothing in or out yet this month." : "Nothing in or out yet. Tick off a first payment on the Funding tab and it shows up here by itself."}</td></tr>` : ""}
      ${open ? m.entries.map((e) => `<tr><td>${short(e.date)}</td><td>${name(e, v)}${e.people && v.people === e.key ? names(e) : ""}</td><td>${e.category}</td><td class="${e.amount > 0 ? "plus" : ""}">${signed(e.amount)}</td></tr>`).join("") : ""}</tbody>`;
  }).join("")}</table>`;
}
