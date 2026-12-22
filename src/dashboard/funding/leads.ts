// The logic behind the Sponsors tab: today's line-up, the groups, what a call or an email changes,
// pasting a list, the email templates and what works. Only calculations: the names are in the
// private database (see online.ts). The page itself is in crm.ts.
// Check it with: node --test src/dashboard/funding/leads.test.ts
import {
  addDays, days, friday, isLocked, ROUTES,
  type Contact, type Funding, type Outcome, type Person, type Route, type Stage, type Template, type Touch, type Turn,
} from "./numbers.ts";

/** A club or business on the sponsors side. The captain has their own steps on the Funding tab. */
export const isSponsor = (c: Contact) => ROUTES[c.route].side === "sponsors" && !c.captain;
export const sponsorsOf = (f: Funding) => f.contacts.filter(isSponsor);

/** Called, emailed or met, or already further than the bench. */
export const isContacted = (c: Contact) => c.stage !== 0 || !!c.log?.some((t) => t.kind !== "note");

/** The furthest they ever got: someone who said no after talking still talked. */
export function reached(c: Contact) {
  const stages = [c.stage, ...(c.history ?? []).map((h) => h.stage)].filter((s): s is 0 | 1 | 2 | 3 | 4 => s !== "out");
  return Math.max(isContacted(c) ? 1 : 0, ...stages);
}

/** They said something back: a no counts too. */
export const answered = (c: Contact) =>
  c.stage === "out" || reached(c) >= 2 || !!c.log?.some((t) => t.outcome && t.outcome !== "none" && t.outcome !== "sent");

/** The next working day: after Friday comes Monday. */
export function workday(now: string) {
  let day = addDays(now, 1);
  while ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())) day = addDays(day, 1);
  return day;
}

// ---------- Where everyone is ----------

export const GROUPS = {
  late: "Late",
  today: "Today",
  week: "This week",
  later: "Later",
  theirs: "Their ball",
  signed: "Signed",
  no: "Said no",
  bench: "Not contacted yet",
} as const;
export type Group = keyof typeof GROUPS;

/** Their ball, until the day it rolls back to us. */
export const isTheirs = (c: Contact, now: string) => c.turn === "them" && !(c.due && c.due <= now);

export function groupOf(c: Contact, now: string): Group {
  if (c.stage === "out") return "no";
  if (c.stage === 4) return "signed";
  if (isTheirs(c, now)) return "theirs";
  if (!c.turn) return c.stage === 0 ? "bench" : "later";
  // Ours, or theirs and it rolled back. No day means now.
  if (!c.due || c.due === now) return "today";
  if (c.due < now) return "late";
  return c.due <= friday(now) ? "week" : "later";
}

/** Who already sponsors a club comes first: that's who to ask first. */
const clubFirst = (a: Contact, b: Contact) => Number(!a.club) - Number(!b.club) || a.name.localeCompare(b.name);

/** Oldest first: the latest date, then the longest wait. */
const byDue = (a: Contact, b: Contact) => (a.due ?? "").localeCompare(b.due ?? "") || (a.since ?? "").localeCompare(b.since ?? "");

/** Everyone in a group, in the order to do them. */
export function grouped(list: Contact[], now: string) {
  const groups = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, [] as Contact[]])) as Record<Group, Contact[]>;
  for (const c of list) groups[groupOf(c, now)].push(c);
  for (const g of ["late", "today", "week", "later"] as const) groups[g].sort(byDue);
  groups.theirs.sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  const latest = (c: Contact) => c.log?.[0]?.date ?? c.since ?? "";
  for (const g of ["signed", "no"] as const) groups[g].sort((a, b) => latest(b).localeCompare(latest(a)));
  groups.bench.sort(clubFirst);
  return groups;
}

/**
 * Today's line-up: everyone who's late or due today, and who was already done today. Businesses
 * wait until the registration. Skipped ones go to the back.
 */
export function lineup(f: Funding, now: string, skipped: string[] = []) {
  const open = sponsorsOf(f).filter((c) => !isLocked(f, c));
  const groups = grouped(open, now);
  const todo = [...groups.late, ...groups.today];
  const back = (c: Contact) => Number(skipped.includes(c.id));
  todo.sort((a, b) => back(a) - back(b));
  const done = open.filter((c) => !todo.includes(c) && c.log?.some((t) => t.date === now && t.kind !== "note"));
  return { done, todo };
}

/** The ones to call next when the line-up is empty: whoever sponsors a club first. */
export const nextUp = (f: Funding, count: number) =>
  sponsorsOf(f).filter((c) => c.stage === 0 && !c.turn && !isLocked(f, c)).sort(clubFirst).slice(0, count);

// ---------- After a call, an email or a meeting ----------

type Result = { label: string; turn: Turn; next: string; stage: Stage | null; due: (now: string) => string };

/** What each answer does: whose ball it is, the next step, and how far on the pitch at least. */
export const OUTCOMES: Record<Outcome, Result> = {
  none: { label: "No answer", turn: "us", next: "Call again", stage: 1, due: workday },
  later: { label: "Call back on…", turn: "us", next: "Call back", stage: 1, due: workday },
  sent: { label: "Sent", turn: "them", next: "Answers the email", stage: 1, due: (now) => addDays(now, 7) },
  info: { label: "Interested, send info", turn: "us", next: "Send the information", stage: 2, due: (now) => now },
  meeting: { label: "Meeting planned", turn: "us", next: "Meeting", stage: 2, due: workday },
  offer: { label: "Offer on the table", turn: "them", next: "Thinks about the offer", stage: 3, due: (now) => addDays(now, 7) },
  yes: { label: "They said yes", turn: null, next: "", stage: null, due: () => "" },
  no: { label: "Not interested", turn: null, next: "", stage: "out", due: () => "" },
};

export const KINDS = { call: "Call", email: "Email", meeting: "Meeting", note: "Note" } as const;
export type Kind = keyof typeof KINDS;

/** The answers that make sense after each way of getting in touch. */
export const outcomesFor = (kind: Kind): Outcome[] =>
  kind === "call" ? ["none", "later", "info", "meeting", "offer", "yes", "no"]
  : kind === "email" ? ["sent", "info", "meeting", "offer", "yes", "no"]
  : ["info", "meeting", "offer", "yes", "no"];

/** What the next step and its day are, before you change them. */
export const outcomeDefaults = (outcome: Outcome, now: string) => ({ next: OUTCOMES[outcome].next, due: OUTCOMES[outcome].due(now) });

/** Only further, never back: a call back doesn't undo an offer. */
function forward(stage: Stage, least: Stage | null): Stage {
  if (least === null) return stage;
  if (least === "out") return "out";
  return stage === "out" ? least : (Math.max(stage, least) as Stage);
}

export type Logged = { kind: Kind; outcome: Outcome; note: string; next: string; due: string; template?: string };

/**
 * Adds it to the log and moves the shirt. A yes doesn't move it here: the goal asks what they
 * give, so that's done on the pitch.
 */
export function logTouch(c: Contact, a: Logged, now: string) {
  const result = OUTCOMES[a.outcome];
  const touch: Touch = { date: now, kind: a.kind, text: a.note.trim() || result.label, outcome: a.outcome };
  if (a.template) touch.template = a.template;
  c.log = [touch, ...(c.log ?? [])];
  if (a.outcome === "yes") return;
  const stage = forward(c.stage, result.stage);
  const turn = result.turn;
  const next = turn ? a.next.trim() || result.next : "";
  const due = turn ? a.due || null : null;
  if (stage !== c.stage || turn !== c.turn || next !== c.next) {
    if (c.next || c.stage !== 0) (c.history ??= []).push({ date: now, stage: c.stage, turn: c.turn, next: c.next });
    c.since = now;
  }
  Object.assign(c, { stage, turn, next, due });
}

/** Into today's line-up. */
export function lineUp(c: Contact, now: string) {
  if (c.turn !== "us" || !c.next) {
    if (c.next || c.stage !== 0) (c.history ??= []).push({ date: now, stage: c.stage, turn: c.turn, next: c.next });
    c.since = now;
  }
  Object.assign(c, { turn: "us", next: c.turn === "us" && c.next ? c.next : isContacted(c) ? "Call" : "First call", due: now });
}

// ---------- Email ----------

export const firstName = (p?: Person) => p?.name.trim().split(/\s+/)[0] ?? "";

/** The template with {person}, {name} and {club} filled in. */
export const fill = (text: string, c: Contact, person?: Person) =>
  text.replace(/\{person\}/g, firstName(person ?? c.people?.[0])).replace(/\{name\}/g, c.name).replace(/\{club\}/g, c.club ?? "");

export const mailto = (to: string, subject: string, body: string) =>
  `mailto:${encodeURIComponent(to).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

// ---------- Pasting a list ----------

export type Row = { name: string; route: Route; club: string; place: string; website: string; person: Person | null };

const COLUMNS = ["name", "type", "club", "person", "role", "email", "phone", "place", "website"] as const;
type Column = (typeof COLUMNS)[number];
/** Without a header row, the columns are in this order. */
const ORDER: Column[] = ["name", "type", "club", "person", "email", "phone", "place", "website"];
const HEADERS: Record<Column, string[]> = {
  name: ["name", "naam", "business", "company", "bedrijf", "bedrijfsnaam", "organisation", "organization"],
  type: ["type", "soort", "kind", "club or business"],
  club: ["club", "sponsors", "sponsor of", "sponsort", "vereniging", "club they sponsor"],
  person: ["person", "contact", "contact person", "contactpersoon", "who"],
  role: ["role", "functie", "job"],
  email: ["email", "e-mail", "mail", "email address"],
  phone: ["phone", "telephone", "tel", "telefoon", "telefoonnummer", "mobile", "mobiel"],
  place: ["place", "plaats", "city", "town", "stad", "woonplaats"],
  website: ["website", "site", "web", "url"],
};
const header = (cell: string) => COLUMNS.find((col) => HEADERS[col].includes(cell.trim().toLowerCase().replace(/[:*]$/, ""))) ?? null;

const CLUB = /^(s\.?v\.?|v\.?v\.?|r\.?k\.?s?v\.?v?\.?|a\.?v\.?v\.?|h\.?s\.?v\.?|f\.?c\.?|s\.?c\.?)\s/i;
const routeOf = (type: string, name: string): Route =>
  /club|vereniging/i.test(type) ? "clubs" : /business|bedrijf|company/i.test(type) ? "business" : CLUB.test(name) ? "clubs" : "business";

/**
 * Rows copied from a spreadsheet: tabs between the cells, or else semicolons or commas. A first
 * row with column names decides the order. Names that are already there are skipped.
 */
export function parseList(text: string, existing: string[]) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const sep = lines.some((l) => l.includes("\t")) ? "\t" : lines.some((l) => l.includes(";")) ? ";" : ",";
  const cells = lines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, "$1")));
  const named = cells[0]?.map(header) ?? [];
  const hasHeader = named.includes("name") && named.filter(Boolean).length >= 2;
  const columns = hasHeader ? named : ORDER;
  const seen = new Set(existing.map((n) => n.trim().toLowerCase()));
  const rows: Row[] = [];
  const skipped: string[] = [];
  for (const line of hasHeader ? cells.slice(1) : cells) {
    const get = (col: Column) => line[columns.indexOf(col)] ?? "";
    const name = get("name");
    if (!name) continue;
    if (seen.has(name.toLowerCase())) {
      skipped.push(name);
      continue;
    }
    seen.add(name.toLowerCase());
    const person: Person = { name: get("person") };
    for (const col of ["role", "phone", "email"] as const) if (get(col)) person[col] = get(col);
    rows.push({
      name, route: routeOf(get("type"), name), club: get("club"), place: get("place"), website: get("website"),
      person: person.name || person.phone || person.email ? person : null,
    });
  }
  return { rows, skipped };
}

/** A pasted row as a shirt on the bench. */
export const fromRow = (r: Row, id: string, now: string): Contact => ({
  id, name: r.name, route: r.route, stage: 0, turn: null, next: "", due: null, since: now, notes: "", history: [],
  ...(r.club && { club: r.club }), ...(r.place && { place: r.place }), ...(r.website && { website: r.website }),
  ...(r.person && { people: [r.person] }),
  log: [{ date: now, kind: "note", text: "Pasted in from a list" }],
});

// ---------- What works ----------

export function stats(f: Funding, now: string, templates: Template[] = f.templates ?? []) {
  const all = sponsorsOf(f);
  const asked = all.filter(isContacted);
  const signed = (list: Contact[]) => list.filter((c) => c.stage === 4).length;
  const row = (name: string, list: Contact[]) => ({ name, asked: list.filter(isContacted).length, signed: signed(list) });

  // The first email each of them got, by template.
  const firstEmail = (c: Contact) => [...(c.log ?? [])].reverse().find((t) => t.kind === "email");
  const emails = templates.map((t) => {
    const got = asked.filter((c) => firstEmail(c)?.template === t.id);
    return { name: t.name, sent: got.length, answered: got.filter(answered).length };
  }).filter((t) => t.sent);

  // Monday to Friday of this week (next week's on Saturday and Sunday is still empty, so this one).
  const weekday = new Date(`${now}T00:00:00Z`).getUTCDay();
  const monday = addDays(now, weekday === 0 ? -6 : 1 - weekday);
  const touches = all.flatMap((c) => c.log ?? []);
  const week = ["Mon", "Tue", "Wed", "Thu", "Fri"].map((name, i) => {
    const day = addDays(monday, i);
    const on = touches.filter((t) => t.date === day);
    return { name, day, calls: on.filter((t) => t.kind === "call").length, emails: on.filter((t) => t.kind === "email").length };
  });

  return {
    total: all.length,
    contacted: asked.length,
    talking: all.filter((c) => c.stage === 2 || c.stage === 3).length,
    signed: signed(all),
    funnel: [
      { name: "Contacted", count: asked.length },
      { name: "Answered", count: asked.filter(answered).length },
      { name: "Talking", count: asked.filter((c) => reached(c) >= 2).length },
      { name: "Offer", count: asked.filter((c) => reached(c) >= 3).length },
      { name: "Signed", count: signed(asked) },
    ],
    emails,
    who: [
      row("Businesses", all.filter((c) => c.route === "business")),
      row("Clubs", all.filter((c) => c.route === "clubs")),
      row("Already sponsor a club", all.filter((c) => c.club)),
    ],
    week,
    weekCalls: week.reduce((n, d) => n + d.calls, 0),
    weekEmails: week.reduce((n, d) => n + d.emails, 0),
  };
}
export type Stats = ReturnType<typeof stats>;

/** The clubs that are sponsored, with how many sponsors each, most first. */
export function clubs(list: Contact[]) {
  const count = new Map<string, number>();
  for (const c of list) if (c.club?.trim()) count.set(c.club.trim(), (count.get(c.club.trim()) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** How long ago, for the timeline: negative is the past. */
export const offset = (date: string, now: string) => days(now, date);
