// The public numbers on the website: the start budget, the monthly budget, the money raised
// and the session log. Donations and sessions are read from the CSV files in data/ while the
// site is built, so a change to those files goes online with the next deploy.
// A mistake in one of the files stops the build, so wrong numbers never go online.
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadFinances, totals, parseCsv, parseDate, money, monthLabel } from "./dashboard/finances";
import { START_BUDGET, MONTHLY_BUDGET, SEASONS, type Season } from "./site";

const FINANCES_FILE = "data/finances.csv";
const SESSIONS_FILE = "data/sessions.csv";

/** "€1,250", or "€XX" for an amount that isn't known yet. */
export const euro = (n: number | null) => (n === null ? "€XX" : money(n));

/** The start budget and its total (null until every amount is filled in). */
export function startBudget() {
  const complete = START_BUDGET.every((i) => i.amount !== null);
  const total = complete ? START_BUDGET.reduce((n, i) => n + (i.amount ?? 0), 0) : null;
  return { items: START_BUDGET, total };
}

/** The monthly budget with each cost's share of the total, for the bar. */
export function monthlyBudget() {
  const total = MONTHLY_BUDGET.reduce((n, i) => n + i.amount, 0);
  const items = MONTHLY_BUDGET.map((i) => ({ ...i, percent: (i.amount / total) * 100 }));
  return { items, total };
}

/** Money raised against the start budget, for the progress bar. */
export async function goal() {
  const { total } = startBudget();
  const { moneyIn, donations } = await donationTotals();
  return {
    raised: moneyIn,
    total,
    percent: total ? Math.min(100, (moneyIn / total) * 100) : 0,
    donations:
      donations === 0 ? "No donations yet" : `${donations} donation${donations === 1 ? "" : "s"} so far`,
  };
}

/** The totals of data/finances.csv. Only the amount raised and the number of donations are shown. */
async function donationTotals() {
  const { transactions, problems, error } = await loadFinances(FINANCES_FILE);
  if (error) throw new Error(`${FINANCES_FILE}: ${error}`);
  if (problems.length) {
    const p = problems[0];
    throw new Error(`${FINANCES_FILE}, row ${p.row}: ${p.message}`);
  }
  return totals(transactions);
}

export type Session = { date: string; players: number | null; minutes: number | null; drills: string };

/** Every logged session in data/sessions.csv, newest first. */
export function loadSessions(): Session[] {
  const path = resolve(process.cwd(), SESSIONS_FILE);
  if (!existsSync(path)) return [];
  const rows = parseCsv(readFileSync(path, "utf8"));
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const toNumber = (s: string) => (s.trim() === "" ? null : Number(s));

  const sessions: Session[] = [];
  rows.slice(1).forEach((cells, i) => {
    if (cells.every((c) => c.trim() === "")) return;
    const get = (name: string) => (cells[col(name)] ?? "").trim();
    const date = parseDate(get("date"));
    const players = toNumber(get("players"));
    const minutes = toNumber(get("minutes"));
    if (!date || Number.isNaN(players) || Number.isNaN(minutes)) {
      throw new Error(`${SESSIONS_FILE}, row ${i + 2}: use a date like 2027-03-02 and plain numbers for players and minutes`);
    }
    sessions.push({ date, players, minutes, drills: get("drills") });
  });
  return sessions.sort((a, b) => b.date.localeCompare(a.date));
}

// ---------- The seasons ----------
/** The season that is being played or prepared: the last one in src/site.ts. */
export const currentSeason = SEASONS[SEASONS.length - 1];
/** The school year of a season, which its tournaments also belong to. */
export const seasonYear = (season: Season) => Number(season.firstSession.slice(0, 4));

const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** "Season one" for season 1. */
export const seasonName = (number: number) => `Season ${NUMBERS[number - 1] ?? number}`;
/** The page with the sticker album of a season: "/season-one/". */
export const seasonUrl = (number: number) => `/${seasonName(number).toLowerCase().replace(" ", "-")}/`;

// Dates are "YYYY-MM-DD" strings, handled in UTC so a time zone can't shift a day.
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);

/** The ISO week number: weeks start on Monday, and week 1 holds the year's first Thursday. */
function isoWeek(d: Date) {
  const thursday = new Date(d);
  thursday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3);
  const january1 = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - january1) / 86400000 / 7) + 1;
}

/** Every planned session: the training days within the school terms, without holidays. */
export function plannedSessions(season = currentSeason): string[] {
  const { firstSession, trainingDays, terms, holidays } = season;
  const dates: string[] = [];
  const last = toDate(terms[terms.length - 1].to);
  for (const d = toDate(firstSession); d <= last; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = toIso(d);
    const inTerm = terms.some(({ from, to }) => from <= day && day <= to);
    if (inTerm && trainingDays.includes(d.getUTCDay()) && !holidays.includes(day)) dates.push(day);
  }
  return dates;
}

/** The weeks of the year (ISO week numbers) with at least one planned session. */
export function trainingWeeks(): Set<number> {
  return new Set(plannedSessions().map((day) => isoWeek(toDate(day))));
}

/** One entry per school term: its planned sessions, the months they fall in, and the sessions held. */
export function seasonTerms(sessions: Session[], season = currentSeason) {
  const planned = plannedSessions(season);
  return season.terms.map(({ name, from, to }) => {
    const days = planned.filter((day) => from <= day && day <= to);
    // The months under the squares: the session each month starts at, and how many it has.
    const months: { label: string; start: number; count: number }[] = [];
    days.forEach((day, i) => {
      const label = monthLabel(day.slice(0, 7));
      const last = months[months.length - 1];
      if (last && last.label === label) last.count++;
      else months.push({ label, start: i + 1, count: 1 });
    });
    return {
      name,
      range: months.length ? `${months[0].label} – ${months[months.length - 1].label}` : "",
      planned: days.length,
      held: sessions.filter((s) => from <= s.date && s.date <= to).length,
      months,
    };
  });
}
