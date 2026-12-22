// The sums behind the funding dashboard. Only calculations: the names and amounts are in the
// private database (see online.ts).
// Check them with: node --test src/dashboard/funding/numbers.test.ts

// ---------- The data ----------

/** The ways to reach people. Supporters are people, sponsors are clubs and businesses. */
export const ROUTES = {
  network: { name: "Own network", side: "supporters" },
  parents: { name: "Club parents", side: "supporters" },
  door: { name: "Door-to-door", side: "supporters" },
  clubs: { name: "Clubs", side: "sponsors" },
  business: { name: "Businesses", side: "sponsors" },
} as const;
export type Route = keyof typeof ROUTES;
export type Side = "supporters" | "sponsors";

/** Where a shirt stands. The number of a stage is its place in this list. */
export const STAGES = ["On the bench", "First contact", "Talking", "Offer on the table", "Goal"] as const;
export type Stage = 0 | 1 | 2 | 3 | 4 | "out";

/** Who has the ball: us, them, or nobody. All dates are YYYY-MM-DD. */
export type Turn = "us" | "them" | null;

/** Something that has to be done before the next thing can start. */
export type Step = {
  id: string;
  name: string;
  /** Who does it, for the lists: "The notary". */
  who?: string;
  turn: Turn;
  next: string;
  due?: string | null;
  since?: string | null;
  done: string | null;
};

/** A shirt on the pitch: a person, a club (for its parents or as a sponsor) or a business. */
export type Contact = {
  id: string;
  name: string;
  route: Route;
  stage: Stage;
  turn: Turn;
  next: string;
  /** Ours: when we do it. Theirs: when the ball rolls back to us. */
  due: string | null;
  /** When the ball last changed hands. */
  since: string | null;
  notes?: string;
  /** Club parents and door-to-door: how many people were asked, and how many said no. */
  asked?: number;
  no?: number;
  /** Pays for the gear and wears the armband. Doesn't count towards the goal. */
  captain?: boolean;
  steps?: Step[];
  brings?: string;
  history?: { date: string; stage: Stage; turn: Turn; next: string }[];
  // ---- Clubs and businesses, filled in on the Sponsors tab ----
  /** Who to talk to there. */
  people?: Person[];
  place?: string;
  website?: string;
  /** The clubs this business already sponsors. Older data has one `club`: read both with clubsOf in leads.ts. */
  clubs?: string[];
  /** @deprecated One club, from before `clubs`. Saving a card turns it into `clubs`. */
  club?: string;
  /** 1 start here, 2 next, 3 later. */
  priority?: 1 | 2 | 3;
  /** Their sponsor level, as the club calls it: "Main sponsor", "Bronze sponsor". */
  level?: string;
  /** From the KvK (see enrich.mjs): their KvK number and location number. */
  kvk?: string;
  branch?: string;
  /** Their main activity, in the KvK's words. */
  sector?: string;
  /** Working people, as they told the KvK: often not kept up to date, so it's shown as a size. */
  employees?: number;
  /** In the KvK: no unsolicited advertising by post or at the door. */
  noMailing?: boolean;
  /** The day the KvK data was looked up. */
  checked?: string;
  /** Every call, email and meeting, the newest first. */
  log?: Touch[];
};

export type Person = { name: string; role?: string; phone?: string; email?: string };

/** What happened after a call, an email or a meeting. See OUTCOMES in leads.ts. */
export type Outcome = "none" | "later" | "sent" | "info" | "meeting" | "offer" | "yes" | "no";
export type Touch = { date: string; kind: "call" | "email" | "meeting" | "note"; text: string; outcome?: Outcome; template?: string };

/** A football club around us whose sponsors we ask: only for reference, it isn't in the line-up. */
export type Club = {
  id: string;
  name: string;
  town: string;
  teams?: number;
  email?: string;
  phone?: string;
  /** Their sponsor contact, or other notes on who to talk to. */
  contact?: string;
  website?: string;
  size?: string;
  /** As the user wrote it: "1st choice", "Backup", "Later". */
  priority?: string;
  notes?: string;
};

/** An email that's sent to many: {person}, {name} and {club} are filled in. */
export type Template = { id: string; name: string; subject: string; body: string };

/** Money: a monthly gift, a one-off gift or sponsor deal, or a collection at a club. */
export type Gift = {
  id: string;
  name: string;
  route: Route;
  contact: string | null;
  kind: "monthly" | "once" | "collection";
  amount: number;
  /** Amounts from before a change: what was paid up to that day stays as it was. */
  earlier?: { until: string; amount: number }[];
  /** The day they said yes. */
  yes: string;
  /** The (first) payment. Null means promised. */
  from: string | null;
  /** Monthly gifts that stopped: the last day that counts. */
  until?: string | null;
  /** Stopped for a while and came back: nothing was paid from the first to the last day. */
  pauses?: { from: string; until: string }[];
  /** A one-off gift from someone we asked, so it counts as a yes. */
  asked?: boolean;
};

/** Money that went out. */
export type Expense = { id: string; date: string; name: string; category: string; amount: number };

export type Funding = {
  rev: number;
  name: string;
  plan: {
    donors: number;
    /** The usual monthly gift. */
    gift: number;
    /** What has to be in the bank at kick-off. */
    pays: { name: string; amount: number }[];
    /** Half of it has to be there on this day. */
    half: string;
    kickoff: string;
  };
  opening: Step[];
  contacts: Contact[];
  gifts: Gift[];
  /** Differences between this dashboard and the bank, such as payment costs. */
  corrections: { id: string; date: string; amount: number }[];
  /** Filled in on the Finances tab. Missing until the first one. */
  expenses?: Expense[];
  /** The emails on the Sponsors tab. Missing until the first one. */
  templates?: Template[];
  /** The football clubs whose sponsors we ask. Missing until the first one. */
  clubs?: Club[];
  /** The Google Sheet new sponsors come in from (see page.ts): only its ID. */
  sheet?: { id: string };
};

// ---------- Dates and euros ----------

const DAY = 864e5;
const ms = (date: string) => Date.parse(`${date}T00:00:00Z`);
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Today on this laptop's clock, not in UTC. */
export function today(now = new Date()) {
  return iso(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}
export const days = (from: string, to: string) => Math.round((ms(to) - ms(from)) / DAY);
export const addDays = (date: string, n: number) => iso(ms(date) + n * DAY);

/** The same day n months later, or the last day of that month if it is shorter. */
export function addMonths(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return iso(Date.UTC(y, m - 1 + n, Math.min(d, last)));
}

export const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(ms(date)).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

/** "Today", "Tomorrow", "Thursday", "12 January" or "3 days late". */
export function dayName(date: string, now: string) {
  const n = days(now, date);
  if (n < 0) return n === -1 ? "1 day late" : `${-n} days late`;
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  return n < 7 ? formatDate(date, { weekday: "long" }) : formatDate(date, { day: "numeric", month: "long" });
}

/** The Friday of this week, or of next week when the weekend has started. */
export function friday(now: string) {
  const weekday = new Date(ms(now)).getUTCDay();
  return addDays(now, weekday === 6 ? 6 : 5 - weekday);
}

const cents = (n: number) => Math.round(n * 100) / 100;
export const sum = <T>(list: T[], of: (item: T) => number) => cents(list.reduce((n, item) => n + of(item), 0));

/** €1,250. With `exact`, cents are shown when there are any. */
export function eur(n: number, exact = false) {
  const digits = exact && !Number.isInteger(cents(n)) ? 2 : 0;
  const text = Math.abs(digits ? n : Math.round(n)).toLocaleString("en-IE", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${n < 0 && text !== "0" ? "−" : ""}€${text}`;
}

// ---------- Money ----------

export type Payment = { date: string; amount: number; route: Route; gift: Gift };

const amountOn = (gift: Gift, date: string) =>
  gift.earlier?.find((e) => date <= e.until)?.amount ?? gift.amount;

/** Every payment up to and including a day. Monthly gifts repeat by themselves. */
export function payments(f: Funding, until: string): Payment[] {
  const list: Payment[] = [];
  for (const gift of f.gifts) {
    if (!gift.from) continue;
    const add = (date: string) => list.push({ date, amount: amountOn(gift, date), route: gift.route, gift });
    if (gift.kind !== "monthly") {
      if (gift.from <= until) add(gift.from);
      continue;
    }
    const last = gift.until && gift.until < until ? gift.until : until;
    for (let i = 0, date = gift.from; date <= last; i++, date = addMonths(gift.from, i)) {
      if (!gift.pauses?.some((p) => date >= p.from && date <= p.until)) add(date);
    }
  }
  return list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export const stopped = (gift: Gift, now: string) => !!gift.until && gift.until < now;

/** Someone stops giving every month: from today nothing is counted any more. */
export function stopGift(gift: Gift, now: string) {
  gift.until = addDays(now, -1);
}
/** They're back: it counts again from today, but not for the time in between. */
export function resumeGift(gift: Gift, now: string) {
  if (!gift.until) return;
  const from = addDays(gift.until, 1);
  if (from < now) gift.pauses = [...(gift.pauses ?? []), { from, until: addDays(now, -1) }];
  gift.until = null;
}

/** Changes a monthly amount from now on. What was already paid stays as it was. */
export function changeAmount(gift: Gift, amount: number, now: string) {
  if (amount === gift.amount) return;
  if (gift.kind === "monthly" && gift.from && gift.from < now) {
    gift.earlier = [...(gift.earlier ?? []), { until: addDays(now, -1), amount: gift.amount }];
  }
  gift.amount = amount;
}

/** One line of "Every euro": a gift, a month of monthly gifts, or a correction. */
export type Line = {
  key: string;
  date: string | null;
  month?: string;
  name: string;
  what: string;
  side: Side | null;
  amount: number;
  gift?: Gift;
  correction?: string;
};

/** Everything that came in, newest first, with the promises on top. */
export function everyEuro(f: Funding, now: string): Line[] {
  const what = { monthly: "Every month", once: "One-off", collection: "Collection" };
  const line = (g: Gift, date: string | null, amount: number): Line => ({
    key: `${g.id}-${date}`, date, name: g.name, what: what[g.kind], side: ROUTES[g.route].side, amount, gift: g,
  });
  const promised = f.gifts
    .filter((g) => (!g.from || g.from > now) && !isDonor(g) && !stopped(g, now))
    .map((g) => line(g, null, g.amount));

  // The monthly donors are one line per month: there can be forty of them.
  const months = new Map<string, Line & { count: number }>();
  const lines: Line[] = [];
  for (const p of payments(f, now)) {
    if (!isDonor(p.gift)) {
      lines.push(line(p.gift, p.date, p.amount));
      continue;
    }
    const month = p.date.slice(0, 7);
    const row = months.get(month) ?? {
      key: month, date: p.date, month, name: "", what: "Every month", side: "supporters" as Side, amount: 0, count: 0,
    };
    row.count++;
    row.amount = cents(row.amount + p.amount);
    row.date = p.date;
    row.name = row.count === 1 ? "1 monthly donor" : `${row.count} monthly donors`;
    months.set(month, row);
  }
  for (const c of f.corrections) {
    if (c.date > now) continue;
    lines.push({ key: c.id, date: c.date, name: "Costs and corrections", what: "Bank", side: null, amount: c.amount, correction: c.id });
  }
  const done = [...lines, ...months.values()].sort((a, b) => (a.date! < b.date! ? 1 : a.date! > b.date! ? -1 : 0));
  return [...promised, ...done];
}

/** A monthly gift from a person: one of the season tickets. */
export const isDonor = (g: Gift) => g.kind === "monthly" && ROUTES[g.route].side === "supporters";

// ---------- Whose turn it is ----------

/** One line in "Your ball" or "Their ball". */
export type Ball = {
  id: string;
  kind: "contact" | "step";
  name: string;
  next: string;
  due: string | null;
  /** Days since the ball came here. */
  waiting: number | null;
  /** They had it, but didn't answer in time. */
  back: boolean;
};

export const currentStep = (steps: Step[]) => steps.find((s) => !s.done) ?? null;

/** Businesses stay on the bench until the foundation is registered. The captain may play. */
export const isRegistered = (f: Funding) => f.opening.find((s) => s.id === "registration")?.done ?? null;
export const isLocked = (f: Funding, c: Contact) => c.route === "business" && !c.captain && !isRegistered(f);

export const captain = (f: Funding) => f.contacts.find((c) => c.captain && c.stage !== "out") ?? null;

function balls(f: Funding, now: string) {
  const step = currentStep(f.opening);
  const all = [
    ...f.contacts.filter((c) => c.stage !== "out").map((c) => ({ ...c, kind: "contact" as const })),
    ...(step ? [{ ...step, name: step.who ?? step.name, kind: "step" as const }] : []),
  ];
  const ours: Ball[] = [];
  const theirs: Ball[] = [];
  for (const c of all) {
    if (!c.turn) continue;
    const back = c.turn === "them" && !!c.due && c.due <= now;
    const ball: Ball = {
      id: c.id, kind: c.kind, name: c.name, next: c.next, back,
      due: c.due ?? null,
      waiting: c.since ? Math.max(0, days(c.since, now)) : null,
    };
    (c.turn === "us" || back ? ours : theirs).push(ball);
  }
  // First what has been open the longest: counted from the day it had to be done, or else from
  // the day it came to us.
  const when = (b: Ball) => (b.due ? days(now, b.due) : -(b.waiting ?? 0));
  ours.sort((a, b) => when(a) - when(b));
  theirs.sort((a, b) => (b.waiting ?? -1) - (a.waiting ?? -1));
  const soon = addDays(now, 7);
  return {
    us: ours.filter((b) => !b.due || b.due <= soon),
    later: ours.filter((b) => b.due && b.due > soon),
    them: theirs,
  };
}

// ---------- Everything together ----------

export type RouteRow = {
  id: Route;
  name: string;
  side: Side;
  asked: number;
  yes: number;
  thinking: number;
  no: number;
  raised: number;
  perAsk: number;
};

export function numbers(f: Funding, now: string) {
  const goal = sum(f.plan.pays, (p) => p.amount);
  const half = goal / 2;

  // What is (or was, or will be) in the bank on a day, if nothing changes.
  const spentOn = (date: string) => (f.expenses ?? []).filter((e) => e.date <= date);
  const bankOn = (date: string) =>
    cents(sum(payments(f, date), (p) => p.amount) + sum(f.corrections.filter((c) => c.date <= date), (c) => c.amount) - sum(spentOn(date), (e) => e.amount));
  // The goal is the coach and the tournament. What's already paid for those still counts towards it.
  const forGoal = (date: string) => sum(spentOn(date).filter((e) => e.category === "Head coach" || e.category === "Tournaments"), (e) => e.amount);
  const savedOn = (date: string) => cents(bankOn(date) + forGoal(date));
  const soFar = payments(f, now);
  const from = (side: Side) => sum(soFar.filter((p) => ROUTES[p.route].side === side), (p) => p.amount);
  const bank = bankOn(now);
  const saved = savedOn(now);
  const onKickoff = savedOn(f.plan.kickoff);

  // The monthly donors. Only the ones who really pay count.
  const monthly = f.gifts.filter((g) => isDonor(g) && !stopped(g, now));
  const paying = monthly.filter((g) => g.from && g.from <= now);
  const saidYes = monthly.filter((g) => !g.from || g.from > now);
  const left = Math.max(0, f.plan.donors - paying.length - saidYes.length);
  const everyMonth = (side: Side) =>
    sum(
      f.gifts.filter((g) => g.kind === "monthly" && ROUTES[g.route].side === side && g.from && g.from <= now && !stopped(g, now)),
      (g) => g.amount,
    );

  const routes = (Object.keys(ROUTES) as Route[]).map((id): RouteRow => {
    const own = f.contacts.filter((c) => c.route === id && !c.captain);
    const said = f.gifts.filter((g) => g.route === id && (g.kind === "monthly" || g.asked));
    const no = own.filter((c) => c.stage === "out").length;
    const thinking = own.filter((c) => c.stage === 1 || c.stage === 2 || c.stage === 3).length;
    let row = { yes: said.length, no, thinking };
    if (id === "parents" || id === "door") {
      // Counted as people, not as clubs. Whoever was asked and didn't answer is thinking.
      const through = (c: Contact) => said.filter((g) => g.contact === c.id).length;
      const refused = sum(own, (c) => c.no ?? 0);
      const asked =
        sum(own, (c) => Math.max(c.asked ?? 0, through(c) + (c.no ?? 0))) +
        said.filter((g) => !own.some((c) => c.id === g.contact)).length;
      row = { yes: said.length, no: refused, thinking: asked - said.length - refused };
    } else if (ROUTES[id].side === "sponsors") {
      row.yes = own.filter((c) => c.stage === 4).length;
    }
    const asked = row.yes + row.no + row.thinking;
    const raised = sum(soFar.filter((p) => p.route === id), (p) => p.amount);
    return { id, ...ROUTES[id], ...row, asked, raised, perAsk: asked ? raised / asked : 0 };
  });
  const side = (name: Side) => {
    const own = routes.filter((r) => r.side === name);
    const add = (of: (r: RouteRow) => number) => sum(own, of);
    const asked = add((r) => r.asked);
    const raised = add((r) => r.raised);
    return {
      asked, raised, yes: add((r) => r.yes), everyMonth: everyMonth(name), perAsk: asked ? raised / asked : 0,
    };
  };

  // At this rate: how many more parents to ask for the donors that are still missing.
  const parents = routes.find((r) => r.id === "parents")!;
  const rate = parents.yes / parents.asked;

  return {
    goal, half, bank, saved, onKickoff,
    /** Spent on anything but the goal. */
    otherCosts: cents(sum(spentOn(now), (e) => e.amount) - forGoal(now)),
    onHalf: savedOn(f.plan.half),
    supporters: from("supporters"),
    sponsors: from("sponsors"),
    corrections: sum(f.corrections.filter((c) => c.date <= now), (c) => c.amount),
    toHalf: Math.max(0, half - saved),
    toGoal: Math.max(0, goal - saved),
    toFind: Math.max(0, goal - onKickoff),
    beforeHalf: now < f.plan.half,
    daysLeft: days(now, f.plan.kickoff),
    paying, saidYes, left,
    routes,
    total: { supporters: side("supporters"), sponsors: side("sponsors") },
    parentsRate: parents.yes ? Math.round(1 / rate) : null,
    askParents: parents.yes && left ? Math.ceil(left / rate) : null,
    ...balls(f, now),
  };
}
export type Numbers = ReturnType<typeof numbers>;

// ---------- Reading what was typed ----------

/** Reads 12.50, 12,50, € 12, 1,250 and 1.250. Null if it isn't an amount above zero. */
export function parseAmount(text: string) {
  // A dot or comma with three digits behind it separates the thousands.
  const clean = text.replace(/[€\s]/g, "").replace(/[.,](?=\d{3}(\D|$))/g, "").replace(",", ".");
  const n = /^\d+(\.\d+)?$/.test(clean) ? cents(Number(clean)) : 0;
  return n > 0 ? n : null;
}

/**
 * Who joined, one per line: "Sanne" gives the usual amount, "Sanne 25" gives €25.
 * A line with only a number is that many people whose names aren't known yet.
 */
export function parseJoined(text: string, usual: number): { name: string; amount: number }[] {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).flatMap((line) => {
    if (/^\d{1,3}$/.test(line)) return Array.from({ length: Number(line) }, () => ({ name: "", amount: usual }));
    const match = line.match(/^(.*?[^\s,;:€–-])[\s,;:€–-]+(\d+(?:[.,]\d{1,2})?)$/);
    const amount = match && parseAmount(match[2]);
    return [match && amount ? { name: match[1], amount } : { name: line, amount: usual }];
  });
}
