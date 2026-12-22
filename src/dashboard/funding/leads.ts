// The logic behind the Sponsors tab: today's line-up, the groups, what a call or an email changes,
// pasting a list, the email templates and what works. Only calculations: the names are in the
// private database (see online.ts). The page itself is in crm.ts.
// Check it with: node --test src/dashboard/funding/leads.test.ts
import {
  addDays, days, friday, isLocked, ROUTES,
  type Club, type Contact, type Funding, type Outcome, type Person, type Route, type Stage, type Template, type Touch, type Turn,
} from "./numbers.ts";

// ---------- The clubs they sponsor, and where to start ----------

/** The clubs a business sponsors. Older data has one `club`. */
export const clubsOf = (c: Contact): string[] =>
  c.clubs?.length ? c.clubs : c.club?.trim() ? [c.club.trim()] : [];

/** "Club A", "Club A and Club B", "Club A, Club B and Club C". */
export const and = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0] ?? "");

export const PRIORITIES = { 1: "Start here", 2: "Next", 3: "Later" } as const;

/** People, as a size: the KvK number is what they once told, so a class says more than a count. */
export const SIZES = [[1, "1 person"], [9, "2–9 people"], [49, "10–49 people"], [99, "50–99 people"], [Infinity, "100+ people"]] as const;
export const sizeOf = (n?: number) => (n == null ? "" : n === 0 ? "No staff" : SIZES.find(([max]) => n <= max)![1]);
export type Priority = keyof typeof PRIORITIES;
/** Without a priority, in the middle. */
export const priorityOf = (c: Contact): Priority => c.priority ?? 2;

/** The club's card, by name. */
export const clubOf = (f: Funding, name: string) => f.clubs?.find((k) => k.name.toLowerCase() === name.trim().toLowerCase());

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

/**
 * Who to ask first: the priority, then who sponsors the most clubs. Otherwise the order they came
 * in, so a list keeps its own order.
 */
const askFirst = (a: Contact, b: Contact) =>
  priorityOf(a) - priorityOf(b) || clubsOf(b).length - clubsOf(a).length;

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
  groups.bench.sort(askFirst);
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

/** The ones to call next when the line-up is empty: the priority first, then who sponsors the most clubs. */
export const nextUp = (f: Funding, count: number) =>
  sponsorsOf(f).filter((c) => c.stage === 0 && !c.turn && !isLocked(f, c)).sort(askFirst).slice(0, count);

/** The bench in three: start here, next, later. */
export function byPriority(list: Contact[]) {
  const parts: Record<Priority, Contact[]> = { 1: [], 2: [], 3: [] };
  for (const c of list) parts[priorityOf(c)].push(c);
  return parts;
}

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
  text.replace(/\{person\}/g, firstName(person ?? c.people?.[0])).replace(/\{name\}/g, c.name).replace(/\{club\}/g, and(clubsOf(c)));

export const mailto = (to: string, subject: string, body: string) =>
  `mailto:${encodeURIComponent(to).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

// ---------- Pasting a list ----------

export type Row = {
  name: string; route: Route; clubs: string[]; place: string; website: string; person: Person | null;
  priority?: Priority; level: string;
} & KvkData;

/** What the KvK knows, from a list made with enrich.mjs. */
export type KvkData = Partial<Pick<Contact, "kvk" | "branch" | "sector" | "employees" | "noMailing" | "checked">>;
/** A contact that's already there, with what a list adds: newer KvK data, or what was still missing. */
export type Update = {
  id: string; name: string;
  fields: KvkData & Partial<Pick<Contact, "place" | "website" | "level" | "priority" | "clubs" | "people">>;
};
export type ClubRow = Omit<Club, "id">;

const COLUMNS = [
  "name", "type", "club", "person", "role", "email", "phone", "place", "website", "priority", "level",
  "kvk", "branch", "sector", "employees", "nomailing", "checked",
] as const;
type Column = (typeof COLUMNS)[number];
/** Without a header row, the columns are in this order. */
const ORDER: Column[] = ["name", "type", "club", "person", "email", "phone", "place", "website"];
const HEADERS: Record<Column, string[]> = {
  name: ["name", "naam", "business", "company", "bedrijf", "bedrijfsnaam", "organisation", "organization"],
  type: ["type", "soort", "kind", "club or business"],
  club: ["club", "clubs", "sponsors", "sponsor of", "sponsort", "vereniging", "club they sponsor", "clubs they sponsor", "sponsors these clubs"],
  person: ["person", "contact", "contact person", "contactpersoon", "who"],
  role: ["role", "functie", "job"],
  email: ["email", "e-mail", "mail", "email address"],
  phone: ["phone", "telephone", "tel", "telefoon", "telefoonnummer", "mobile", "mobiel"],
  place: ["place", "plaats", "city", "town", "stad", "woonplaats"],
  website: ["website", "site", "web", "url"],
  priority: ["priority", "prioriteit"],
  level: ["sponsor level", "level", "sponsorship", "package", "pakket"],
  kvk: ["kvk number", "kvk", "kvk-nummer", "kvknummer", "kvk nummer"],
  branch: ["location number", "vestigingsnummer"],
  sector: ["sector", "branche", "activity"],
  employees: ["employees", "people", "werkzame personen", "medewerkers"],
  nomailing: ["non-mailing", "no mailing", "nonmailing"],
  checked: ["checked", "checked on"],
};
/** "Teams (Aug 2025):" is "teams". */
const plain = (cell: string) => cell.trim().toLowerCase().replace(/[:*]$/, "").replace(/\s*\(.*\)$/, "");
const header = (cell: string) => COLUMNS.find((col) => HEADERS[col].includes(plain(cell))) ?? null;

/** The columns of a list of clubs, with Club and Town and no business name. */
const CLUB_HEADERS: Record<keyof ClubRow, string[]> = {
  name: ["club", "vereniging"],
  town: ["town", "place", "plaats", "city"],
  teams: ["teams"],
  email: HEADERS.email,
  phone: HEADERS.phone,
  contact: ["sponsor contact", "contact", "contact person", "contactpersoon"],
  website: ["website or source", "website", "site", "url"],
  size: ["other size info", "size", "members"],
  priority: ["priority", "prioriteit"],
  notes: ["notes", "note", "opmerkingen"],
};

const CLUB = /^(s\.?v\.?|v\.?v\.?|r\.?k\.?s?v\.?v?\.?|a\.?v\.?v\.?|h\.?s\.?v\.?|f\.?c\.?|s\.?c\.?)\s/i;
/** Someone who sponsors clubs is a business. */
const routeOf = (type: string, name: string, clubs: string[]): Route =>
  /club|vereniging/i.test(type) ? "clubs" : /business|bedrijf|company/i.test(type) || clubs.length ? "business" : CLUB.test(name) ? "clubs" : "business";

/** "1 - Start here", "start", "Backup", "3": the priority, or nothing. */
export function readPriority(text: string): Priority | undefined {
  const t = text.trim().toLowerCase();
  const n = /^([123])\b/.exec(t)?.[1];
  if (n) return Number(n) as Priority;
  if (/start|first|1st|eerst/.test(t)) return 1;
  if (/next|backup|volgende/.test(t)) return 2;
  if (/later/.test(t)) return 3;
  return undefined;
}

/** The same website, however it's written: "https://www.x.nl/" is "x.nl". */
export const siteOf = (url = "") => url.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");

/**
 * Rows copied from a spreadsheet: tabs between the cells, or else semicolons or commas. A first
 * row with column names decides the order. Names and websites that are already there are skipped.
 * A list with Club and Town but no business name is a list of clubs: those become club cards.
 */
export function parseList(text: string, existing: Contact[]) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const sep = lines.some((l) => l.includes("\t")) ? "\t" : lines.some((l) => l.includes(";")) ? ";" : ",";
  const cells = lines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, "$1")));
  const named = cells[0]?.map(header) ?? [];
  const rows: Row[] = [];
  const skipped: string[] = [];
  const updates: Update[] = [];
  if (!named.includes("name") && named.includes("club") && named.includes("place")) return { rows, skipped, updates, clubs: clubRows(cells) };

  const hasHeader = named.includes("name") && named.filter(Boolean).length >= 2;
  const columns = hasHeader ? named : ORDER;
  // Who's already there: by KvK number first, then website, then name.
  const byKvk = new Map(existing.filter((c) => c.kvk).map((c) => [c.kvk!, c]));
  const bySite = new Map(existing.filter((c) => siteOf(c.website)).map((c) => [siteOf(c.website), c]));
  const byName = new Map(existing.map((c) => [c.name.trim().toLowerCase(), c]));
  const kvks = new Set<string>(), sites = new Set<string>(), names = new Set<string>();
  for (const line of hasHeader ? cells.slice(1) : cells) {
    const get = (col: Column) => line[columns.indexOf(col)] ?? "";
    const name = get("name");
    if (!name) continue;
    const site = siteOf(get("website"));
    const kvk = get("kvk").replace(/\D/g, "");
    const data = kvkData(get);
    const there = (kvk && byKvk.get(kvk)) || (site && bySite.get(site)) || byName.get(name.toLowerCase());
    const person: Person = { name: get("person") };
    for (const col of ["role", "phone", "email"] as const) if (get(col)) person[col] = get(col);
    const known = person.name || person.phone || person.email ? person : null;
    // Several clubs in one cell, with commas between them (in a list with tabs or semicolons).
    const clubs = get("club").split(sep === "," ? /\s*\/\s*/ : /\s*[,/]\s*/).map((c) => c.trim()).filter(Boolean);
    const priority = readPriority(get("priority"));
    if (there) {
      const fields = missing(there, data, { place: get("place"), website: get("website"), level: get("level"), priority, clubs, person: known });
      if (fields) updates.push({ id: there.id, name: there.name, fields });
      else skipped.push(name);
      continue;
    }
    if ((kvk && kvks.has(kvk)) || (site && sites.has(site)) || names.has(name.toLowerCase())) {
      skipped.push(name);
      continue;
    }
    if (kvk) kvks.add(kvk);
    if (site) sites.add(site);
    names.add(name.toLowerCase());
    rows.push({
      name, route: routeOf(get("type"), name, clubs), clubs, place: get("place"), website: get("website"),
      person: known,
      ...(priority && { priority }), level: get("level"), ...data,
    });
  }
  return { rows, skipped, updates, clubs: [] as ClubRow[] };
}

/** The KvK columns of a row, only the ones that are filled in. */
function kvkData(get: (col: Column) => string): KvkData {
  const d: KvkData = {};
  const kvk = get("kvk").replace(/\D/g, "");
  if (/^\d{8}$/.test(kvk)) d.kvk = kvk;
  const branch = get("branch").replace(/\D/g, "");
  if (branch) d.branch = branch;
  if (get("sector")) d.sector = get("sector");
  const people = Number.parseInt(get("employees"), 10);
  if (Number.isInteger(people) && people >= 0) d.employees = people;
  const mailing = get("nomailing").toLowerCase();
  if (/^(yes|ja|true|1)$/.test(mailing)) d.noMailing = true;
  else if (/^(no|nee|false|0)$/.test(mailing)) d.noMailing = false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(get("checked"))) d.checked = get("checked");
  return d;
}

/** The same person, however they were written down: the same email, phone or name. */
export function samePerson(a: Person, b: Person) {
  const digits = (t?: string) => (t ?? "").replace(/\D/g, "").replace(/^31/, "0");
  const name = (t: string) => t.trim().toLowerCase();
  if (a.email && b.email && a.email.toLowerCase() === b.email.toLowerCase()) return true;
  if (digits(a.phone).length > 5 && digits(a.phone) === digits(b.phone)) return true;
  const [x, y] = [name(a.name), name(b.name)];
  return !!x && !!y && (x === y || y.startsWith(`${x} `) || x.startsWith(`${y} `));
}

type Extra = { place: string; website: string; level: string; priority?: Priority; clubs: string[]; person: Person | null };

/**
 * What a list adds to a contact that's already there. The KvK fields are refreshed when the list's
 * check is newer. Everything else only fills a gap: a club or a person that isn't on the card yet,
 * a website, a level, a priority or a place when there's none. Their calls, stage and notes, and
 * anything already filled in, are never touched.
 */
function missing(c: Contact, d: KvkData, x: Extra): Update["fields"] | null {
  const fields: Update["fields"] = {};
  const fresh = d.kvk && !(c.kvk && c.kvk !== d.kvk) && !(c.checked && d.checked && d.checked <= c.checked);
  if (fresh) {
    const changed = (Object.keys(d) as (keyof KvkData)[]).some((k) => k !== "checked" && d[k] !== c[k]);
    if (changed || !c.checked) Object.assign(fields, d);
  }
  if (!c.place && x.place) fields.place = x.place;
  if (!c.website && x.website) fields.website = x.website;
  if (!c.level && x.level) fields.level = x.level;
  if (!c.priority && x.priority) fields.priority = x.priority;
  const had = clubsOf(c);
  const more = x.clubs.filter((k) => !had.some((h) => h.toLowerCase() === k.toLowerCase()));
  if (more.length) fields.clubs = [...had, ...more];
  if (x.person && !(c.people ?? []).some((p) => samePerson(p, x.person!))) fields.people = [...(c.people ?? []), x.person];
  return Object.keys(fields).length ? fields : null;
}

/** Puts what a list adds on a contact. */
export function applyUpdate(c: Contact, fields: Update["fields"]) {
  Object.assign(c, fields);
  if (fields.clubs) delete c.club;
}

// ---------- A Google Sheet ----------

/** The sheet's ID from its link, or the ID itself. */
export function sheetIdOf(text: string) {
  const t = text.trim();
  return /\/spreadsheets\/d\/([\w-]{20,})/.exec(t)?.[1] ?? (/^[\w-]{20,}$/.test(t) ? t : null);
}

/**
 * What a tab of the sheet holds, by its first row: companies (a Company column and more), clubs
 * (Club and Town, no company), or neither, like the explanation, which is then left alone.
 */
export function tabKind(values: string[][] = []): "companies" | "clubs" | null {
  const named = (values[0] ?? []).map((c) => header(String(c ?? "").trim()));
  if (named.includes("name")) return named.filter(Boolean).length >= 2 ? "companies" : null;
  return named.includes("club") && named.includes("place") ? "clubs" : null;
}

/** A tab of the sheet as the rows of a list, the way Paste a list reads them. */
export const fromSheet = (values: string[][] = []) =>
  values.map((row) => row.map((cell) => String(cell ?? "").replace(/[\t\r\n]+/g, " ").trim()).join("\t")).join("\n");

function clubRows(cells: string[][]): ClubRow[] {
  const at = (key: keyof ClubRow) => cells[0].findIndex((cell) => CLUB_HEADERS[key].includes(plain(cell)));
  const index = Object.fromEntries((Object.keys(CLUB_HEADERS) as (keyof ClubRow)[]).map((k) => [k, at(k)])) as Record<keyof ClubRow, number>;
  return cells.slice(1).flatMap((line) => {
    const get = (k: keyof ClubRow) => (index[k] < 0 ? "" : line[index[k]] ?? "").trim();
    if (!get("name")) return [];
    let notes = get("notes");
    let contact = get("contact");
    // "Sponsor contact: Anna de Vries." in the notes is who to talk to.
    const said = /sponsor contact:\s*([^.]+)\.\s*/i.exec(notes);
    if (!contact && said) {
      contact = said[1].trim();
      notes = notes.replace(said[0], "").trim();
    }
    const club: ClubRow = { name: get("name"), town: get("town") };
    const teams = Number.parseInt(get("teams"), 10);
    if (teams) club.teams = teams;
    for (const [k, v] of [["email", get("email")], ["phone", get("phone")], ["contact", contact], ["website", get("website")], ["size", get("size")], ["priority", get("priority")], ["notes", notes]] as const) {
      if (v) club[k] = v;
    }
    return [club];
  });
}

/**
 * Club cards from a list: a club that's already there is filled in again, the rest are added. With
 * `gapsOnly` (the linked sheet), a club that's there only gets what's still empty on its card.
 */
export function mergeClubs(list: Club[], rows: ClubRow[], newId: () => string, gapsOnly = false) {
  const out = [...list];
  let added = 0, updated = 0;
  for (const r of rows) {
    const i = out.findIndex((k) => k.name.toLowerCase() === r.name.toLowerCase());
    if (i >= 0 && gapsOnly) {
      const gaps = Object.fromEntries(Object.entries(r).filter(([k, v]) => v && !out[i][k as keyof Club]));
      if (Object.keys(gaps).length) {
        out[i] = { ...out[i], ...gaps };
        updated++;
      }
    } else if (i >= 0) {
      out[i] = { ...out[i], ...r };
      updated++;
    } else {
      out.push({ id: newId(), ...r });
      added++;
    }
  }
  return { list: out, added, updated };
}

/** A pasted row as a shirt on the bench. `source` is where the list came from. */
export const fromRow = (r: Row, id: string, now: string, source = ""): Contact => ({
  id, name: r.name, route: r.route, stage: 0, turn: null, next: "", due: null, since: now, notes: "", history: [],
  ...(r.clubs.length && { clubs: r.clubs }), ...(r.priority && { priority: r.priority }), ...(r.level && { level: r.level }),
  ...(r.kvk && { kvk: r.kvk }), ...(r.branch && { branch: r.branch }), ...(r.sector && { sector: r.sector }),
  ...(r.employees != null && { employees: r.employees }), ...(r.noMailing != null && { noMailing: r.noMailing }), ...(r.checked && { checked: r.checked }),
  ...(r.place && { place: r.place }), ...(r.website && { website: r.website }),
  ...(r.person && { people: [r.person] }),
  log: [{ date: now, kind: "note", text: source.trim() ? `From: ${source.trim()}` : "Pasted in from a list" }],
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
      row("Already sponsor a club", all.filter((c) => clubsOf(c).length)),
      // Whether starting here works better: only once there are priorities.
      ...(all.some((c) => c.priority)
        ? ([1, 2, 3] as Priority[]).map((p) => row(PRIORITIES[p], all.filter((c) => priorityOf(c) === p)))
        : []),
    ],
    // Which size says yes: only once the KvK data is there.
    sizes: [...SIZES.map(([, name]) => name), "No staff"]
      .map((name) => row(name, all.filter((c) => sizeOf(c.employees) === name)))
      .filter((r) => all.some((c) => sizeOf(c.employees) === r.name)),
    week,
    weekCalls: week.reduce((n, d) => n + d.calls, 0),
    weekEmails: week.reduce((n, d) => n + d.emails, 0),
  };
}
export type Stats = ReturnType<typeof stats>;

/** The clubs that are sponsored, with how many sponsors each, most first. */
export function clubs(list: Contact[]) {
  const count = new Map<string, number>();
  for (const c of list) for (const k of clubsOf(c)) count.set(k, (count.get(k) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Does this business sponsor that club? */
export const sponsors = (c: Contact, club: string) => clubsOf(c).some((k) => k.toLowerCase() === club.trim().toLowerCase());

/** Every club, with a card or only named by a sponsor: their sponsors and how many were contacted. */
export function clubTable(f: Funding) {
  const all = sponsorsOf(f);
  const names = new Map<string, string>();
  for (const k of f.clubs ?? []) names.set(k.name.toLowerCase(), k.name);
  for (const c of all) for (const k of clubsOf(c)) if (!names.has(k.toLowerCase())) names.set(k.toLowerCase(), k);
  return [...names.values()]
    .map((name) => {
      const list = all.filter((c) => sponsors(c, name));
      return { name, card: clubOf(f, name), sponsors: list, contacted: list.filter(isContacted).length };
    })
    .sort((a, b) => b.sponsors.length - a.sponsors.length || a.name.localeCompare(b.name));
}

/** How long ago, for the timeline: negative is the past. */
export const offset = (date: string, now: string) => days(now, date);
