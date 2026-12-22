// The Sponsors tab: today's line-up with one call at a time, everyone grouped by when, what
// works, and the cards to fill in. It only shows; the logic is in leads.ts, the clicks in page.ts.
import { choice, closeLink, field, link, links, title, when, type Answers } from "./cards";
import { dayName, eur, formatDate, isLocked, isRegistered, STAGES, type Club, type Contact, type Funding, type Person, type Template } from "./numbers";
import {
  byPriority, clubOf, clubs, clubsOf, clubTable, fill, isContacted, GROUPS, groupOf, grouped, KINDS, nextUp, offset, OUTCOMES, outcomesFor, mergeClubs, parseList,
  PRIORITIES, sizeOf, sponsors, sponsorsOf, workday,
  type Group, type Kind, type Priority, type Stats,
} from "./leads";
import { esc } from "./pitch";

const dot = '<span class="dot">.</span>';
const short = (date: string) => formatDate(date, { day: "numeric", month: "short" });

/** What the tab is showing right now. */
export type CrmView = {
  filter: "" | "business" | "clubs";
  /** "" is everyone, "*" whoever sponsors a club, or else the name of one club. */
  club: string;
  search: string;
  /** Groups that were opened or closed by hand. */
  open: Partial<Record<Group, boolean>>;
  /** The same for start here, next and later on the bench. */
  prio: Partial<Record<Priority, boolean>>;
  /** Skipped for now: to the back of the line-up, until the page reloads. */
  skipped: string[];
  /** The one in the middle of the line-up. */
  current: string | null;
};

// ---------- Small parts ----------

const phoneLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
const who = (p?: Person) => (p?.name ? `${esc(p.name)}${p.role ? `, ${esc(p.role.toLowerCase())}` : ""}` : p?.phone ? "General number" : "");
/** Someone with a name: without one, it's a general number or address. */
const namedOf = (c: Contact) => c.people?.find((p) => p.name.trim());
export const siteLink = (w: string) => (/^https?:\/\//i.test(w) ? w : `https://${w}`);
const siteText = (w: string) => w.replace(/^https?:\/\//i, "").replace(/^www\./, "").replace(/\/.*$/, "");
/** Their place, or else the town of the first club they sponsor: most sponsor close to home. */
const townOf = (f: Funding, c: Contact) => c.place || (clubOf(f, clubsOf(c)[0] ?? "")?.town ?? "").replace(/\s*\(.*\)$/, "");
const searchLink = (f: Funding, c: Contact) =>
  `https://www.google.com/search?q=${encodeURIComponent([c.name, townOf(f, c)].filter(Boolean).join(" "))}`;
/** Sector, size and KvK number, with the day it was looked up. */
function kvkLine(c: Contact) {
  if (!c.kvk && !c.sector && c.employees == null) return "";
  const parts = [
    c.sector && esc(c.sector),
    sizeOf(c.employees),
    c.kvk && `<a href="https://www.kvk.nl/zoeken/?source=all&q=${c.kvk}" target="_blank" rel="noopener">KvK ${c.kvk}</a>`,
    c.checked && `checked ${short(c.checked)}`,
  ].filter(Boolean);
  return `<p class="kvkl">${parts.join(" · ")}</p>`;
}

/** What they told the KvK: no unsolicited advertising by post or at the door. */
const NO_MAILING = "They told the KvK they don't want unsolicited advertising by post or at the door. Better to call first.";

/** "Sponsors Club A (Town), Club B": each club opens its card. */
function clubLine(f: Funding, c: Contact) {
  const list = clubsOf(c);
  if (!list.length) return "";
  const one = (name: string) => {
    const town = clubOf(f, name)?.town;
    return `<button type="button" data-club="${esc(name)}">${esc(name)}</button>${town ? ` <span class="muted">(${esc(town.replace(/\s*\((.*)\)$/, ", $1"))})</span>` : ""}`;
  };
  return `<p class="club">Sponsors ${list.map(one).join(", ")}${c.level ? ` <span class="lvl">· ${esc(c.level)}</span>` : ""}</p>`;
}
const firstPhone = (c: Contact) => c.people?.find((p) => p.phone)?.phone ?? "";
const typeOf = (c: Contact) => (c.route === "clubs" ? "Club" : "Business");
/** "today", "tomorrow", "Friday", "19 January": for in the middle of a sentence. */
const lowerDay = (date: string, now: string) => dayName(date, now).replace(/^(Today|Tomorrow|\d+ days? late)$/, (d) => d.toLowerCase());

/** The stage as four small blocks: first contact, talking, an offer, a goal. */
export function bar(c: Contact) {
  if (c.stage === "out") return '<span class="sb out">Said no</span>';
  const at = c.stage;
  return `<span class="sb" title="${STAGES[at]}">${[1, 2, 3, 4].map((i) => `<i class="${i <= at ? "on" : ""}"></i>`).join("")}<em>${STAGES[at]}</em></span>`;
}

/** "3 days late", "Today", "Theirs until Friday". */
function dueText(c: Contact, now: string) {
  if (c.stage === "out" || c.stage === 4) return "";
  if (c.turn === "them" && c.due && c.due > now) return `Theirs. Back to us ${lowerDay(c.due, now)}`;
  if (!c.turn) return "";
  if (!c.due) return "Now";
  const text = dayName(c.due, now);
  return c.due < now ? `<b class="late">${text}</b>` : text;
}

/** Calls, emails and meetings, plus what was changed on the pitch on other days. Newest first. */
function timeline(c: Contact, open = 5) {
  const log = (c.log ?? []).map((t) => ({ date: t.date, html: `<b>${KINDS[t.kind]}</b> · ${esc(t.text)}` }));
  const days = new Set(log.map((t) => t.date));
  const moved = (c.history ?? [])
    .filter((h) => !days.has(h.date))
    .map((h) => ({ date: h.date, html: `<b>${h.stage === "out" ? "Said no" : STAGES[h.stage]}</b>${h.next ? ` · ${esc(h.next)}` : ""}` }));
  const all = [...log, ...moved].sort((a, b) => b.date.localeCompare(a.date));
  if (!all.length) return "";
  const item = (t: (typeof all)[number]) => `<li><time>${short(t.date)}</time><span>${t.html}</span></li>`;
  return `<div class="tl"><h3>The build-up</h3><ol class="num">${all.slice(0, open).map(item).join("")}</ol>
    ${all.length > open ? `<details><summary>And ${all.length - open} earlier</summary><ol class="num">${all.slice(open).map(item).join("")}</ol></details>` : ""}</div>`;
}

// ---------- The first screen ----------

export function top(f: Funding, l: { done: Contact[]; todo: Contact[] }, s: Stats, fromSponsors: number) {
  const headline = l.todo.length ? "Today's line-up" : l.done.length ? "All done for today" : "Nobody to call today";
  const locked = !isRegistered(f) && sponsorsOf(f).some((c) => isLocked(f, c));
  return `<div><h1>${headline}${dot}</h1>
      ${locked ? '<p class="lock">Businesses wait until the registration is ticked on the <a href="#funding">Funding tab</a>.</p>' : ""}</div>
    <div class="figs num">
      <div><b>${l.todo.length}</b><span>to do today</span></div>
      <div><b>${s.contacted}</b><span>of ${s.total} contacted</span></div>
      <div><b>${s.talking}</b><span>talking or an offer</span></div>
      <div><b>${eur(fromSponsors)}</b><span>from ${s.signed} ${s.signed === 1 ? "sponsor" : "sponsors"}</span></div>
    </div>`;
}

const MAX_SHIRTS = 12;

/** The shirts in a row: who's done today, and who's still to come. */
export function line(f: Funding, l: { done: Contact[]; todo: Contact[] }, current: string | null, kit: string) {
  const more = nextUp(f, 5).length;
  const lineMore = (text: string) => (more ? `<button type="button" class="btn-line" data-do="line-up-more">${text}</button>` : "");
  if (!l.done.length && !l.todo.length) {
    return `<div class="none"><p>Nobody in today's line-up.</p>${more ? `${lineMore(`Line up the next ${more}`)}<small>Whoever already sponsors a club goes first.</small>` : '<small>Add sponsors with <button type="button" data-do="new-sponsor">New sponsor</button> or <button type="button" data-do="paste">Paste a list</button>.</small>'}</div>`;
  }
  const shown = l.todo.slice(0, MAX_SHIRTS - Math.min(l.done.length, 4));
  const doneShown = l.done.slice(-Math.min(l.done.length, 4));
  const shirt = (c: Contact, n: number, done: boolean) => {
    return `<li class="${done ? "done" : c.id === current ? "now" : ""}"><button type="button" ${done ? `data-lead="${c.id}"` : `data-current="${c.id}"`}>
      <span class="sh"><img src="${kit}" alt="" width="78" height="89"><b>${n}</b></span>
      <span class="n"><span>${esc(c.name)}</span></span><small>${done ? "Done" : esc(c.next || "Call")}</small></button></li>`;
  };
  const hidden = l.done.length - doneShown.length;
  return `<ol class="line" style="--n:${Math.max(8, doneShown.length + shown.length + (l.todo.length > shown.length ? 1 : 0))}">
      ${doneShown.map((c, i) => shirt(c, hidden + i + 1, true)).join("")}
      ${shown.map((c, i) => shirt(c, l.done.length + i + 1, false)).join("")}
      ${l.todo.length > shown.length ? `<li class="rest"><span>+${l.todo.length - shown.length}</span><small>more today</small></li>` : ""}
    </ol>
    ${l.todo.length ? "" : `<p class="after">${lineMore(`Line up ${more} more`)}</p>`}`;
}

/** The one in the middle of the line-up, with "How did it go?" next to it. */
export function focus(f: Funding, c: Contact, a: Answers, l: { done: Contact[]; todo: Contact[] }, now: string) {
  const at = l.done.length + l.todo.indexOf(c) + 1;
  const total = l.done.length + l.todo.length;
  const phone = firstPhone(c);
  const named = namedOf(c);
  const person = c.people?.find((p) => p.phone === phone && p.name.trim()) ?? named ?? c.people?.find((p) => p.phone === phone);
  const others = (c.people ?? []).filter((p) => p !== person);
  const site = c.website ? `<a href="${esc(siteLink(c.website))}" target="_blank" rel="noopener">${esc(siteText(c.website))}</a>` : "";
  return `<div class="who">
      <p class="muted">Number ${at} of ${total}${c.due && c.due < now ? ` · ${lowerDay(c.due, now)}` : ""}</p>
      <h2 class="lead"><button type="button" data-lead="${c.id}" title="People and details">${esc(c.name)}</button></h2>
      <p class="sub">${[named && who(person), esc(c.place ?? ""), c.route === "clubs" ? "Club" : "", site].filter(Boolean).join(" · ")}</p>
      ${clubLine(f, c)}
      ${kvkLine(c)}
      ${c.noMailing ? `<p class="nomail">${NO_MAILING}</p>` : ""}
      ${named ? "" : `<div class="find"><p><b>Nobody known yet.</b> Ask for whoever does the sponsoring, and write their name down below.</p>
        <p>${c.website ? `<a href="${esc(siteLink(c.website))}" target="_blank" rel="noopener">Their website</a> · ` : ""}<a href="${esc(searchLink(f, c))}" target="_blank" rel="noopener">Search for them</a> · <button type="button" data-lead="${c.id}">Add someone</button></p></div>`}
      ${phone ? `<p class="tel"><a href="${phoneLink(phone)}">${esc(phone)}</a></p>` : `<p class="nophone">No phone number yet. <button type="button" data-lead="${c.id}">Add one</button></p>`}
      <p class="acts">${phone ? `<a class="btn" href="${phoneLink(phone)}">Call</a>` : ""}<button type="button" class="btn-line" data-do="email" data-id="${c.id}">Email</button><button type="button" class="btn-line" data-do="skip">Skip for now</button></p>
      ${others.length ? `<ul class="others">${others.map((p) => `<li>${who(p)}${p.phone ? ` · <a href="${phoneLink(p.phone)}">${esc(p.phone)}</a>` : ""}${p.email ? ` · ${esc(p.email)}` : ""}</li>`).join("")}</ul>` : ""}
      ${c.next ? `<p class="step">Next step: <b>${esc(c.next)}</b></p>` : ""}
      ${c.notes ? `<p class="notes">${esc(c.notes)}</p>` : ""}
      ${timeline(c)}
    </div>
    <form class="card how" data-form="outcome" novalidate>${outcomeFields(c, a, now, false)}</form>`;
}

// ---------- After a call ----------

export const outcomeAnswers = (kind: Kind = "call"): Answers => ({ kind, outcome: "", note: "", next: "", due: "", wname: "", wrole: "", wphone: "", wemail: "" });

/** The person from "Who's the right person?", if anything was filled in. */
export function heardOf(a: Answers): Person | null {
  const p: Person = { name: (a.wname ?? "").trim() };
  for (const k of ["role", "phone", "email"] as const) if (a[`w${k}`]?.trim()) p[k] = a[`w${k}`].trim();
  return p.name || p.phone || p.email ? p : null;
}

function outcomeFields(c: Contact, a: Answers, now: string, inDialog: boolean) {
  const outcome = a.outcome as keyof typeof OUTCOMES | "";
  const result = outcome ? OUTCOMES[outcome] : null;
  const theirs = result?.turn === "them";
  const ask = outcome && outcome !== "none" && !namedOf(c);
  const input = (k: string, label: string, more = "") => `<input name="w${k}" value="${esc(a[`w${k}`] ?? "")}" placeholder="${label}" aria-label="${label}" autocomplete="off" ${more}>`;
  return `${inDialog ? `<div class="head"><p class="label">${esc(c.name)}</p><h2>How did it go?</h2></div>` : "<h2>How did it go?</h2>"}
    ${choice("kind", "How?", (["call", "email", "meeting"] as Kind[]).map((k) => [k, KINDS[k]]), a.kind)}
    ${choice("outcome", "What happened?", outcomesFor(a.kind as Kind).map((o) => [o, OUTCOMES[o].label]), a.outcome, "outcomes")}
    ${outcome ? `
      ${field("note", "What did they say?", a.note, `placeholder="${outcome === "none" ? "Voicemail" : "In a few words"}"`)}
      ${outcome === "yes" ? '<p class="hint">Saving opens their shirt on the Funding tab, to fill in what they give.</p>'
        : outcome === "no" ? '<p class="hint">Their shirt goes to "Said no".</p>'
        : `${ask ? `<fieldset class="people"><legend>Who's the right person? If you heard a name</legend><div class="person">${input("name", "Name")}${input("role", "Role")}${input("phone", "Phone", 'inputmode="tel"')}${input("email", "Email", 'type="email"')}</div></fieldset>` : ""}
           ${field("next", theirs ? "What are they doing?" : "What's the next step?", a.next)}
           ${theirs
             ? when("due", "No answer? Then the ball rolls back on", a.due, [["In a week", addDaysTo(now, 7)], ["In two weeks", addDaysTo(now, 14)]])
             : when("due", "When?", a.due, [["Today", now], [workday(now) === addDaysTo(now, 1) ? "Tomorrow" : "Monday", workday(now)], ["In a week", addDaysTo(now, 7)]])}`}` : ""}
    <p class="wrong" role="alert" hidden></p>
    <button class="btn">${inDialog ? "Save" : "Save, next one"}</button>
    ${inDialog ? links(closeLink) : ""}`;
}
const addDaysTo = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export const outcomeCard = (c: Contact, a: Answers, now: string) =>
  `<form class="card" data-form="outcome" novalidate>${outcomeFields(c, a, now, true)}</form>`;

// ---------- Everyone ----------

const FROM = -28, TO = 14;
const x = (n: number) => `${(((Math.min(TO, Math.max(FROM, n)) - FROM) / (TO - FROM)) * 100).toFixed(2)}%`;

/** The last four weeks and the next two: a mark for every call, email and meeting, and the next step. */
function strip(c: Contact, now: string) {
  const marks = (c.log ?? []).filter((t) => t.kind !== "note" && offset(t.date, now) >= FROM)
    .map((t) => `<i class="m ${t.kind}" style="left:${x(offset(t.date, now))}" title="${short(t.date)}: ${KINDS[t.kind]}, ${esc(t.text)}"></i>`);
  const next = c.turn && c.due && c.stage !== 4 && c.stage !== "out"
    ? `<i class="m next ${c.turn === "them" && c.due > now ? "them" : "us"}" style="left:${x(offset(c.due, now))}" title="${esc(c.next)}"></i>` : "";
  return `<div class="marks" aria-hidden="true"><i class="today" style="left:${x(0)}"></i>${marks.join("")}${next}</div>`;
}

function row(c: Contact, now: string, group: Group) {
  const person = namedOf(c)?.name;
  const list = clubsOf(c);
  const small = [list.length && `Sponsors ${esc(list.join(", "))}`, person && esc(person), !person && !list.length && esc(c.place ?? "")].filter(Boolean).join(" · ");
  const canLineUp = ["bench", "week", "later", "theirs"].includes(group);
  return `<div class="rc"><button type="button" class="nm" data-lead="${c.id}"><b>${esc(c.name)}</b><small>${small || typeOf(c)}</small></button>
    <div>${bar(c)}</div>${strip(c, now)}
    <div class="nx"><span>${esc(c.next)}</span><small>${dueText(c, now) || (c.stage === 4 ? esc(c.log?.find((t) => t.kind !== "note")?.text ?? "") : c.stage === "out" ? esc(c.log?.[0]?.text ?? "") : esc([c.sector, sizeOf(c.employees), c.place].filter(Boolean).join(" · ") || c.level || ""))}</small></div>
    <div class="go">${canLineUp ? `<button type="button" data-lineup="${c.id}" title="Put in today's line-up">Line up</button>` : ""}</div></div>`;
}

const matches = (c: Contact, v: CrmView) => {
  if (v.filter && c.route !== v.filter) return false;
  if (v.club === "*" ? !clubsOf(c).length : v.club && !sponsors(c, v.club)) return false;
  const q = v.search.trim().toLowerCase();
  if (!q) return true;
  return [c.name, ...clubsOf(c), c.level, c.place, c.website, c.sector, c.kvk, c.notes, ...(c.people ?? []).flatMap((p) => [p.name, p.email, p.phone])].some((t) => t?.toLowerCase().includes(q));
};

export function found(f: Funding, now: string, v: CrmView) {
  const list = sponsorsOf(f).filter((c) => matches(c, v));
  if (!list.length) return `<p class="nothing">${sponsorsOf(f).length ? "Nobody found." : "No clubs or businesses yet."}</p>`;
  const groups = grouped(list, now);
  const searching = !!v.search.trim();
  const axis = `<div class="axis"><span></span><span></span><div class="ax">${[-28, -14, 0, 14].map((n) => `<span style="left:${x(n)}">${n === 0 ? "<b>Today</b>" : short(addDaysTo(now, n))}</span>`).join("")}</div><span></span><span></span></div>`;
  const teaser = (items: Contact[], attr: string) =>
    `<p class="more">${items.slice(0, 3).map((c) => esc(c.name)).join(" · ")}${items.length > 3 ? ` and ${items.length - 3} more` : ""}<button type="button" class="btn-line" ${attr} aria-expanded="false">Show them</button></p>`;
  // With priorities, the bench is open, in three: only "Start here" shows everyone.
  const split = groups.bench.some((c) => c.priority);
  const bench = (items: Contact[]) => {
    const parts = byPriority(items);
    return ([1, 2, 3] as Priority[]).filter((p) => parts[p].length).map((p) => {
      const open = searching || (v.prio[p] ?? p === 1);
      return `<div class="pg"><h4><button type="button" data-prio="${p}" aria-expanded="${open}">${PRIORITIES[p]} <span>${parts[p].length}</span></button></h4>
        ${open ? parts[p].map((c) => row(c, now, "bench")).join("") : teaser(parts[p], `data-prio="${p}"`)}</div>`;
    }).join("");
  };
  const sections = (Object.keys(GROUPS) as Group[]).filter((g) => groups[g].length).map((g) => {
    const open = searching || (v.open[g] ?? (g !== "bench" || split));
    const items = groups[g];
    const closed = g === "bench" && !open ? teaser(items, 'data-group="bench"') : "";
    return `<div class="g"><h3><button type="button" data-group="${g}" aria-expanded="${open}">${GROUPS[g]} <span>${items.length}</span></button></h3>
      ${open ? (g === "bench" && split ? bench(items) : items.map((c) => row(c, now, g)).join("")) : closed}</div>`;
  });
  return axis + sections.join("");
}

export function list(f: Funding, now: string, v: CrmView, s: Stats) {
  const all = sponsorsOf(f);
  const count = (route: string) => all.filter((c) => c.route === route).length;
  const sponsored = clubs(all);
  const pressed = (on: boolean) => `aria-pressed="${on}"`;
  return `<div class="ledger crm"><div>
      <h2 class="big">Everyone${dot}</h2>
      <div class="filter"><button type="button" data-crm-filter="" ${pressed(!v.filter)}>Everyone ${all.length}</button><button type="button" data-crm-filter="business" ${pressed(v.filter === "business")}>Businesses ${count("business")}</button><button type="button" data-crm-filter="clubs" ${pressed(v.filter === "clubs")}>Clubs ${count("clubs")}</button>
        ${sponsored.length ? `<select data-crm="club" aria-label="Which club they sponsor"><option value="">Any club</option><option value="*" ${v.club === "*" ? "selected" : ""}>Sponsors a club</option>${sponsored.map(([name, n]) => `<option value="${esc(name)}" ${v.club === name ? "selected" : ""}>Sponsors ${esc(name)} (${n})</option>`).join("")}</select>` : ""}
        <input type="search" data-crm="search" value="${esc(v.search)}" placeholder="Search" aria-label="Search names, people, clubs and places" autocomplete="off"></div>
      <p class="key"><span><i class="m call"></i>Call</span><span><i class="m email"></i>Email</span><span><i class="m meeting"></i>Meeting</span><span><i class="m next us"></i>Next step, mine</span><span><i class="m next them"></i>Theirs, rolls back to us</span></p>
      <div id="crm-found">${found(f, now, v)}</div>
    </div><aside>${aside(s, f)}</aside></div>`;
}

function aside(s: Stats, f: Funding) {
  const top = Math.max(1, ...s.week.map((d) => Math.max(d.calls, d.emails)));
  const first = s.funnel[0].count || 1;
  const templates = f.templates?.length ?? 0;
  return `<p class="acts"><button type="button" class="btn" data-do="new-sponsor">New sponsor</button><button type="button" class="btn-line" data-do="sheet">From the sheet</button><button type="button" class="btn-line" data-do="paste">Paste a list</button></p>
    <h3>This week</h3>
    <div class="wk">${s.week.map((d) => `<div><div class="cols" title="${d.calls} calls, ${d.emails} emails"><i class="c1" style="height:${(d.calls / top) * 100}%"></i><i class="c2" style="height:${(d.emails / top) * 100}%"></i></div><p>${d.name}</p></div>`).join("")}</div>
    <p class="wkey"><i class="k c1"></i>${s.weekCalls} ${s.weekCalls === 1 ? "call" : "calls"} <i class="k c2"></i>${s.weekEmails} ${s.weekEmails === 1 ? "email" : "emails"}</p>
    <h3>What works</h3>
    <div class="fn">${s.funnel.map((r) => `<p><span>${r.name}</span><span>${r.count}</span></p><div><i style="width:${(r.count / first) * 100}%"></i></div>`).join("")}</div>
    ${s.emails.length ? `<table class="wt"><tr><th>First email</th><th>Sent</th><th>Answered</th></tr>${s.emails.map((e) => `<tr><td>${esc(e.name)}</td><td>${e.sent}</td><td>${e.answered}</td></tr>`).join("")}</table>` : ""}
    <table class="wt"><tr><th>Who</th><th>Asked</th><th>Signed</th></tr>${s.who.map((w) => `<tr><td>${w.name}</td><td>${w.asked}</td><td>${w.signed}</td></tr>`).join("")}</table>
    ${s.sizes.length ? `<table class="wt"><tr><th>Size (KvK)</th><th>Asked</th><th>Signed</th></tr>${s.sizes.map((w) => `<tr><td>${w.name}</td><td>${w.asked}</td><td>${w.signed}</td></tr>`).join("")}</table>` : ""}
    ${clubList(f)}
    <p class="tpl"><button type="button" class="btn-line" data-do="templates">Email templates${templates ? ` (${templates})` : ""}</button></p>`;
}

/** The clubs whose sponsors we ask, most sponsors first. */
function clubList(f: Funding) {
  const all = clubTable(f);
  if (!f.clubs?.length && !all.length) return "";
  const item = (k: (typeof all)[number]) =>
    `<li><button type="button" data-club="${esc(k.name)}"><b>${esc(k.name)}</b><span>${k.sponsors.length ? `${k.contacted} of ${k.sponsors.length}` : "No sponsors yet"}</span></button></li>`;
  const SHOWN = 8;
  return `<h3>Clubs</h3><p class="cl-key">Their sponsors, contacted of all</p>
    <ul class="cl">${all.slice(0, SHOWN).map(item).join("")}</ul>
    ${all.length > SHOWN ? `<details class="cl-all"><summary>And ${all.length - SHOWN} more clubs</summary><ul class="cl">${all.slice(SHOWN).map(item).join("")}</ul></details>` : ""}`;
}

// ---------- The cards on top of the page ----------

export function sponsorAnswers(c: Contact | null): Answers {
  const people = c?.people?.length ? c.people : [{ name: "" }];
  const a: Answers = {
    name: c?.name ?? "", route: c?.route === "clubs" ? "clubs" : "business", place: c?.place ?? "", website: c?.website ?? "",
    clubs: c ? clubsOf(c).join(", ") : "", level: c?.level ?? "", priority: c?.priority ? String(c.priority) : "", notes: c?.notes ?? "", people: String(people.length),
  };
  people.forEach((p, i) => Object.assign(a, { [`p${i}name`]: p.name, [`p${i}role`]: p.role ?? "", [`p${i}phone`]: p.phone ?? "", [`p${i}email`]: p.email ?? "" }));
  return a;
}

/** The people on a card, without the empty rows. */
export function peopleOf(a: Answers): Person[] {
  return Array.from({ length: Number(a.people) || 0 }, (_, i): Person => {
    const p: Person = { name: (a[`p${i}name`] ?? "").trim() };
    for (const k of ["role", "phone", "email"] as const) if (a[`p${i}${k}`]?.trim()) p[k] = a[`p${i}${k}`].trim();
    return p;
  }).filter((p) => p.name || p.phone || p.email);
}

export function sponsorCard(f: Funding, c: Contact | null, a: Answers, now: string) {
  const known = [...new Set([...(f.clubs ?? []).map((k) => k.name), ...f.contacts.filter((x) => x.route === "clubs" || x.route === "parents").map((x) => x.name), ...clubs(sponsorsOf(f)).map(([n]) => n)])].sort();
  const person = (i: number) => {
    const input = (k: string, label: string, more = "") => `<input name="p${i}${k}" value="${esc(a[`p${i}${k}`] ?? "")}" placeholder="${label}" aria-label="${label}" autocomplete="off" ${more}>`;
    return `<div class="person">${input("name", "Name")}${input("role", "Role")}${input("phone", "Phone", 'inputmode="tel"')}${input("email", "Email", 'type="email"')}</div>`;
  };
  const g = c ? groupOf(c, now) : null;
  const locked = c ? isLocked(f, c) : false;
  const label = c ? `${typeOf(c)}, ${c.stage === "out" ? "said no" : STAGES[c.stage].toLowerCase()}${c.next ? `. Next: ${esc(c.next)}${c.due ? `, ${lowerDay(c.due, now)}` : ""}` : ""}` : "On the bench";
  return `<form class="card wide-card" data-form="sponsor" novalidate>
    ${title(label, a.name, c ? "" : "Name of the club or business")}
    ${choice("route", "Who are they?", [["business", "A business"], ["clubs", "A club"]], a.route)}
    ${a.route === "business" ? `<div class="pair">${field("clubs", "Which clubs do they sponsor?", a.clubs, 'list="crm-clubs" placeholder="Commas between them"')}${field("level", "As what?", a.level, 'placeholder="Main sponsor"')}</div><datalist id="crm-clubs">${known.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
      ${c ? clubLine(f, c) : ""}` : ""}
    ${c ? kvkLine(c) : ""}
    ${c?.noMailing ? `<p class="hint">${NO_MAILING}</p>` : ""}
    ${choice("priority", "When to ask them", [["1", PRIORITIES[1]], ["2", PRIORITIES[2]], ["3", PRIORITIES[3]]], a.priority || "2")}
    <div class="pair">${field("place", "Place", a.place)}${field("website", "Website", a.website, 'placeholder="example.nl"')}</div>
    <fieldset class="people"><legend>Who to talk to <small>A phone or email without a name is their general one.</small></legend>${Array.from({ length: Number(a.people) || 1 }, (_, i) => person(i)).join("")}
      <button type="button" class="add" data-do="person-add">+ Someone else</button></fieldset>
    <label class="field"><span>Notes</span><textarea name="notes" rows="2">${esc(a.notes)}</textarea></label>
    <p class="wrong" role="alert" hidden></p>
    <button class="btn">${c ? "Save" : "Put them on the bench"}</button>
    ${c ? links(!locked && c.stage !== "out" && c.stage !== 4 && link("log", "Log a call or email"), link("email-card", "Email"), !locked && g !== "today" && g !== "late" && g !== "signed" && g !== "no" && link("line-up", "Put in today's line-up"), link("pitch", "On the pitch"), closeLink) : links(closeLink)}
    ${locked ? "<p class=\"hint\">Businesses can be called once the registration is ticked on the Funding tab.</p>" : ""}
    ${c ? timeline(c, 6) : ""}
  </form>`;
}

export function emailAnswers(f: Funding, c: Contact): Answers {
  const t = f.templates?.[0];
  const to = c.people?.find((p) => p.email);
  return { to: to?.email ?? "", template: t?.id ?? "", subject: t ? fill(t.subject, c, to) : "", body: t ? fill(t.body, c, to) : "" };
}

export function emailCard(f: Funding, c: Contact, a: Answers) {
  const withEmail = (c.people ?? []).filter((p) => p.email);
  const templates = f.templates ?? [];
  return `<form class="card wide-card" data-form="email" novalidate>
    <div class="head"><p class="label">${esc(c.name)}</p><h2>Send an email</h2></div>
    ${withEmail.length > 1 ? choice("to", "To", withEmail.map((p) => [p.email!, p.name || p.email!]), a.to)
      : field("to", "To", a.to, `type="email" placeholder="Their email address"`)}
    ${templates.length ? choice("template", "Which email?", [...templates.map((t): [string, string] => [t.id, esc(t.name)]), ["", "Your own"]], a.template) : ""}
    ${field("subject", "Subject", a.subject)}
    <label class="field"><span>The email</span><textarea name="body" rows="10">${esc(a.body)}</textarea></label>
    <button type="button" class="btn line" data-do="mail">Open in your email</button>
    ${templates.length ? "" : '<p class="hint">Send the same email to many? Save it as a template: <button type="button" data-do="templates">Email templates</button>.</p>'}
    ${!clubsOf(c).length && templates.find((t) => t.id === a.template)?.body.includes("{club}") ? '<p class="hint"><b>Check the email:</b> this template names their club, and no club is filled in for them.</p>' : ""}
    ${c.noMailing ? `<p class="hint"><b>Note:</b> ${NO_MAILING}</p>` : ""}
    <p class="hint">"It's sent" puts it in the build-up, and the ball is theirs for a week.</p>
    <p class="wrong" role="alert" hidden></p>
    <button class="btn">It's sent</button>
    ${links(closeLink)}
  </form>`;
}

export function pastePreview(f: Funding, text: string) {
  const { rows, skipped, updates, clubs: clubRows } = parseList(text, sponsorsOf(f));
  if (clubRows.length) {
    const again = clubRows.filter((k) => clubOf(f, k.name)).length;
    const names = clubRows.slice(0, 4).map((k) => `${esc(k.name)}${k.town ? ` (${esc(k.town)})` : ""}`).join(", ");
    return {
      count: clubRows.length,
      button: `Save ${clubRows.length} ${clubRows.length === 1 ? "club" : "clubs"}`,
      html: `A list of clubs: ${names}${clubRows.length > 4 ? ` and ${clubRows.length - 4} more` : ""}. ${again ? `${clubRows.length - again} new, ${again} already there and filled in again.` : "All new."} They come in as club cards, not in the line-up.`,
    };
  }
  if (!rows.length && !skipped.length && !updates.length) return { count: 0, button: "Put them on the bench", html: "Nothing to add yet." };
  const names = rows.slice(0, 3).map((r) => `${esc(r.name)}${r.clubs.length ? ` (sponsors ${esc(r.clubs.join(", "))})` : ""}`).join(", ");
  const parts = ([1, 2, 3] as Priority[]).map((p) => [p, rows.filter((r) => r.priority === p).length] as const).filter(([, n]) => n);
  const withKvk = rows.filter((r) => r.kvk).length;
  const html = `${rows.length ? `${rows.length} new${parts.length ? ` (${parts.map(([p, n]) => `${n} ${PRIORITIES[p].toLowerCase()}`).join(", ")})` : ""}: ${names}${rows.length > 3 ? ` and ${rows.length - 3} more` : ""}.${withKvk ? ` ${withKvk} with KvK data.` : ""}` : "Nothing new."}`
    + (updates.length ? ` ${updates.length} already on the list get what was missing (a contact person, a club, newer KvK data; nothing is overwritten): ${updates.slice(0, 3).map((u) => esc(u.name)).join(", ")}${updates.length > 3 ? " …" : ""}.` : "")
    + (skipped.length ? ` ${skipped.length} already on the list (same KvK number, website or name), so left out: ${skipped.slice(0, 3).map(esc).join(", ")}${skipped.length > 3 ? " …" : ""}.` : "");
  const button = rows.length ? `Put ${rows.length} on the bench${updates.length ? `, update ${updates.length}` : ""}` : updates.length ? `Update ${updates.length}` : "Put them on the bench";
  return { count: rows.length + updates.length, button, html };
}

export function pasteCard(f: Funding, a: Answers) {
  const p = pastePreview(f, a.rows);
  return `<form class="card wide-card" data-form="paste" novalidate>
    <div class="head"><p class="label">On the bench</p><h2>Paste a list</h2></div>
    <p>Choose the file, or copy the rows in a spreadsheet and paste them. With a first row of column names (Company, Sponsors these clubs, Priority, Sponsor level, Contact person, Email, Phone, Place, Website, and the KvK columns from enrich.mjs) the order doesn't matter. Someone already on the list only gets what was still missing. Without one: name, club or business, the clubs they sponsor, contact person, email, phone, place, website.</p>
    <p>A list with Club and Town and no company becomes club cards.</p>
    <label class="field file"><span>A file</span><input type="file" accept=".tsv,.csv,.txt,text/plain,text/csv,text/tab-separated-values" data-file></label>
    <label class="field"><span>The rows</span><textarea name="rows" rows="8" spellcheck="false" wrap="off">${esc(a.rows)}</textarea></label>
    ${field("source", "Where is this list from?", a.source, 'placeholder="Sponsor pages of the clubs, December 2026"')}
    <p class="hint" data-preview>${p.html}</p>
    <p class="wrong" role="alert" hidden></p>
    <button class="btn" data-count>${p.button}</button>${links(closeLink)}
  </form>`;
}

/** What the linked sheet adds: new sponsors, what's missing on those already here, and club cards. */
export function sheetPreview(f: Funding, a: Answers) {
  const people = pastePreview(f, a.companies ?? "");
  const { clubs: rows } = parseList(a.clubs ?? "", []);
  const { added, updated } = mergeClubs(f.clubs ?? [], rows, () => "", true);
  const clubs = [added && `${added} new ${added === 1 ? "club" : "clubs"}`, updated && `${updated} ${updated === 1 ? "club gets" : "clubs get"} what was missing`].filter(Boolean).join(", ");
  const count = people.count + added + updated;
  const { rows: added2, skipped, updates } = parseList(a.companies ?? "", []);
  const empty = !added2.length && !skipped.length && !updates.length && !rows.length;
  const html = count ? `${people.count ? people.html : ""}${clubs ? ` ${clubs}.` : ""}` : empty ? "There are no rows on the sheet yet, only the column names." : "Nothing new on the sheet: everything on it is already here.";
  const button = count ? [people.count && people.button, (added || updated) && `${added + updated} ${added + updated === 1 ? "club" : "clubs"}`].filter(Boolean).join(", ") : "";
  return { count, button: button.replace(/^./, (c) => c.toUpperCase()), html };
}

export const sheetLink = (id: string) => `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;

export function sheetCard(f: Funding, a: Answers) {
  const linking = !f.sheet || a.relink === "on";
  const head = `<div class="head"><p class="label">On the bench</p><h2>From the sheet</h2></div>`;
  if (linking) {
    return `<form class="card wide-card" data-form="sheet" novalidate>${head}
      <p>Link the Google Sheet you fill in, in your Samba Street Drive. The dashboard only reads it, with your own Google login, and never changes it. Only the ID in its link is kept, in the private database.</p>
      ${field("link", "The link to the sheet", a.link ?? "", 'placeholder="https://docs.google.com/spreadsheets/d/…" spellcheck="false"')}
      <p class="wrong" role="alert" hidden></p>
      <button class="btn">Link the sheet</button>${links(f.sheet ? link("sheet-keep", "Keep the old one") : false, closeLink)}
    </form>`;
  }
  const p = a.state === "read" ? sheetPreview(f, a) : null;
  const status = a.state === "reading" ? `<p class="hint">Reading the sheet …</p>`
    : a.state === "wrong" ? `<p class="wrong" role="alert">${esc(a.message)}</p>`
    : p ? `<p class="hint">${p.html}</p>` : "";
  const button = a.state === "reading" ? ""
    : p?.count ? `<button class="btn">${esc(p.button)}</button>`
    : `<button type="button" class="btn${p ? "-line" : ""}" data-do="sheet-read">${p || a.state === "wrong" ? "Read it again" : "Read the sheet"}</button>`;
  return `<form class="card wide-card" data-form="sheet" novalidate>${head}
    <p>New rows come in as sponsors on the bench, and the Clubs tab as club cards. Who's already here only gets what's still missing: another contact person, a club, newer KvK data. Their calls, notes and what you filled in here stay as they are, and the sheet itself is never changed.</p>
    ${status}
    <p class="wrong" role="alert" hidden></p>
    ${button}${links(`<a href="${sheetLink(f.sheet!.id)}" target="_blank" rel="noopener">Open the sheet</a>`, link("sheet-relink", "Link another sheet"), closeLink)}
  </form>`;
}

// ---------- A club ----------

export const clubAnswers = (k: Club | undefined, name: string): Answers => ({
  name: k?.name ?? name, town: k?.town ?? "", teams: k?.teams ? String(k.teams) : "", email: k?.email ?? "", phone: k?.phone ?? "",
  contact: k?.contact ?? "", website: k?.website ?? "", size: k?.size ?? "", priority: k?.priority ?? "", notes: k?.notes ?? "",
});

/** A club whose sponsors we ask: how to reach them, and where each of their sponsors is. */
export function clubCard(f: Funding, name: string, a: Answers, now: string) {
  const k = clubOf(f, name);
  const list = sponsorsOf(f).filter((c) => sponsors(c, name));
  const groups = grouped(list, now);
  const reach = [
    k?.phone && `<a href="${phoneLink(k.phone)}">${esc(k.phone)}</a>`,
    k?.email && `<a href="mailto:${esc(k.email)}">${esc(k.email)}</a>`,
    k?.website && `<a href="${esc(siteLink(k.website))}" target="_blank" rel="noopener">${esc(siteText(k.website))}</a>`,
  ].filter(Boolean);
  const about = [k?.town, k?.teams && `${k.teams} teams`, k?.size, k?.priority].filter(Boolean).map((t) => esc(String(t)));
  const SHOWN = 12;
  const names = (items: Contact[]) =>
    items.slice(0, SHOWN).map((c) => `<button type="button" data-lead="${c.id}">${esc(c.name)}</button>`).join(" · ")
    + (items.length > SHOWN ? ` and ${items.length - SHOWN} more` : "");
  return `<form class="card wide-card club-card" data-form="club" novalidate>
    <div class="head"><p class="label">Club${about.length ? ` · ${about.join(" · ")}` : ""}</p><h2>${esc(k?.name ?? name)}</h2></div>
    ${reach.length ? `<p class="reach">${reach.join(" · ")}</p>` : '<p class="muted">No phone, email or website yet.</p>'}
    ${k?.contact ? `<p>Sponsor contact: <b>${esc(k.contact)}</b></p>` : ""}
    ${k?.notes ? `<p class="notes">${esc(k.notes)}</p>` : ""}
    <h3>Their sponsors <span class="muted">${list.length ? `${list.filter(isContacted).length} of ${list.length} contacted` : "none on the list"}</span></h3>
    ${(Object.keys(GROUPS) as Group[]).filter((g) => groups[g].length).map((g) => `<p class="spn"><b>${GROUPS[g]} ${groups[g].length}</b> ${names(groups[g])}</p>`).join("")}
    ${list.length ? `<p><button type="button" class="btn-line" data-do="club-filter">Show only its sponsors</button></p>` : ""}
    <details class="edit" ${k ? "" : "open"}><summary>${k ? "Change the details" : "Add the details"}</summary>
      ${field("name", "Name", a.name)}
      <div class="pair">${field("town", "Town", a.town)}${field("teams", "Teams", a.teams, 'inputmode="numeric"')}</div>
      <div class="pair">${field("phone", "Phone", a.phone, 'inputmode="tel"')}${field("email", "Email", a.email, 'type="email"')}</div>
      <div class="pair">${field("contact", "Sponsor contact", a.contact)}${field("website", "Website", a.website)}</div>
      <div class="pair">${field("size", "Size", a.size, 'placeholder="About 800 members"')}${field("priority", "Priority", a.priority, 'placeholder="1st choice"')}</div>
      <label class="field"><span>Notes</span><textarea name="notes" rows="2">${esc(a.notes)}</textarea></label>
      <p class="wrong" role="alert" hidden></p>
      <button class="btn">Save</button>
    </details>
    ${links(closeLink)}
  </form>`;
}

export function templatesCard(f: Funding) {
  const list = f.templates ?? [];
  return `<div class="card wide-card">
    <div class="head"><p class="label">Sponsors</p><h2>Email templates</h2></div>
    ${list.length ? `<ul class="gifts">${list.map((t) => `<li><button type="button" data-template="${t.id}"><b>${esc(t.name)}</b><span>${esc(t.subject)}</span></button></li>`).join("")}</ul>` : "<p>Emails you send to many, with their names filled in.</p>"}
    <button type="button" class="btn" data-template="new">New template</button>${links(closeLink)}
  </div>`;
}

export const templateAnswers = (t: Template | null): Answers => ({ name: t?.name ?? "", subject: t?.subject ?? "", body: t?.body ?? "" });

export function templateCard(a: Answers, isNew: boolean) {
  const example = "Hi {person},&#10;&#10;I saw that {name} sponsors {club}. …";
  return `<form class="card wide-card" data-form="template" novalidate>
    <div class="head"><p class="label">Email template</p><h2>${isNew ? "New template" : esc(a.name) || "Template"}</h2></div>
    ${field("name", "Name, only for you", a.name, 'placeholder="First email to businesses"')}
    ${field("subject", "Subject", a.subject)}
    <label class="field"><span>The email</span><textarea name="body" rows="10" placeholder="${example}">${esc(a.body)}</textarea></label>
    <p class="hint">{person} becomes their first name, {name} the business or club, {club} the club they sponsor.</p>
    <p class="wrong" role="alert" hidden></p>
    <button class="btn">Save</button>${links(link("templates", "All templates"), !isNew && link("remove-template", "Remove"), closeLink)}
  </form>`;
}
