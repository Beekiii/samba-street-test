// The yellow cards: everything that can be filled in or changed. A card only shows and asks;
// page.ts does something with the answers.
import {
  ROUTES, STAGES, addDays, captain, currentStep, dayName, days, eur, formatDate, friday, isDonor, isLocked, parseAmount, parseJoined,
  stopped,
  type Contact, type Expense, type Funding, type Gift, type Numbers, type Route, type Step,
} from "./numbers";
import { COSTS } from "./ledger";
import { esc } from "./pitch";

/** The answers on an open card, by the name of the field. */
export type Answers = Record<string, string>;

/** What an open card is about. */
export type Card =
  | { kind: "contact"; id: string }
  | { kind: "network" }
  | { kind: "more"; zone: string; side: string }
  | { kind: "new" }
  | { kind: "gift"; id: string }
  | { kind: "money"; route: Route | null; monthly: boolean }
  | { kind: "bank" }
  | { kind: "expense"; id: string | null }
  | { kind: "step"; id: string }
  // The Sponsors tab, see crm.ts
  | { kind: "sponsor"; id: string | null }
  | { kind: "outcome"; id: string }
  | { kind: "email"; id: string }
  | { kind: "paste" }
  | { kind: "sheet" }
  | { kind: "templates" }
  | { kind: "template"; id: string | null }
  | { kind: "club"; name: string };

type Option = [value: string, label: string];

// ---------- Parts of a card ----------

export const choice = (name: string, legend: string, options: Option[], on: string, className = "") =>
  `<fieldset class="choice ${className}"><legend>${legend}</legend><div>${options
    .map(([value, label]) => `<label><input type="radio" name="${name}" value="${value}" ${value === on ? "checked" : ""}><span>${label}</span></label>`)
    .join("")}</div></fieldset>`;

export const field = (name: string, label: string, value: string, more = "") =>
  `<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" autocomplete="off" ${more}></label>`;

const euros = (name: string, label: string, value: string) =>
  field(name, label, value, 'inputmode="decimal" placeholder="0"');

/** A date with a few quick picks above it. Picking one fills in the date. */
export const when = (name: string, label: string, value: string, picks: [label: string, date: string][], max = "") =>
  `<div class="when"><label class="field"><span>${label}</span><input type="date" name="${name}" value="${value}" ${max ? `max="${max}"` : ""}></label>
    <p>${picks.filter(([, date], i) => picks.findIndex((p) => p[1] === date) === i).map(([text, date]) => `<button type="button" data-pick="${name}" data-date="${date}" ${date === value ? 'aria-pressed="true"' : ""}>${text}</button>`).join("")}</p></div>`;

export const title = (label: string, name: string, placeholder = "") =>
  `<div class="head"><p class="label">${label}</p><input class="name" name="name" value="${esc(name)}" placeholder="${placeholder}" aria-label="Name" autocomplete="off" spellcheck="false"></div>`;

export const links = (...items: (string | false)[]) => `<div class="row">${items.filter(Boolean).join("")}</div>`;
export const link = (action: string, text: string) => `<button type="button" data-do="${action}">${text}</button>`;
export const closeLink = link("close", "Close");

/** "Is it in?" with the date. The date can be in the past, or a first payment that is planned. */
const paid = (a: Answers, legend: string, no: string, today: string) =>
  `${choice("paid", legend, [["no", no], ["yes", "It's in"]], a.paid)}
   ${a.paid === "yes" ? when("from", "On which day?", a.from || today, [["Today", today], ["Yesterday", addDays(today, -1)]]) : ""}`;

/** Whose ball it is, the next step and when. */
function turn(a: Answers, today: string, nobody: boolean) {
  const options: Option[] = [["us", "I do"], ["them", "They do"]];
  if (nobody) options.push(["none", "Nobody"]);
  if (a.turn === "none") return choice("turn", "Who has the ball?", options, a.turn);
  const mine = a.turn === "us";
  return `${choice("turn", "Who has the ball?", options, a.turn)}
    ${field("next", mine ? "What's the next step?" : "What are they doing?", a.next, `placeholder="${mine ? "Call the youth coordinator back" : "Asks the board"}"`)}
    ${mine
      ? when("due", "When?", a.due, [["Today", today], ["This week", friday(today)], ["Next week", friday(addDays(friday(today), 3))]])
      : when("due", "No answer? Then the ball rolls back on", a.due, [["In a week", addDays(today, 7)], ["In two weeks", addDays(today, 14)]])}`;
}

/** "the own network", "VV Voorbeeld" … for the line above a name. */
const routeLabel: Record<Route, string> = {
  network: "Own network, supporter",
  parents: "Club parents, supporters",
  door: "Door-to-door, supporters",
  clubs: "Club, sponsor",
  business: "Business, sponsor",
};

const giftList = (gifts: Gift[], now: string) =>
  `<ul class="gifts num">${gifts.map((g) => `<li><button type="button" data-gift="${g.id}"><b>${esc(g.name || "No name yet")}</b><span>${eur(g.amount, true)}${g.kind === "monthly" ? " a month" : ""}${stopped(g, now) ? ", stopped" : !g.from || g.from > now ? ", not in yet" : ""}</span></button></li>`).join("")}</ul>`;

// ---------- The contact card, next to the pitch ----------

/** The answers a contact card starts with. `stage` is where the shirt was just dropped. */
export function contactAnswers(f: Funding, c: Contact, stage: number | null, today: string): Answers {
  const moved = stage != null && stage !== c.stage;
  const at = moved ? stage : c.stage === "out" ? 1 : c.stage;
  // After a move the ball is usually on the other side: you called, now they think about it.
  const theirs = moved && at > 0 && at < 4;
  const person = c.route === "network";
  return {
    name: c.name,
    stage: String(at),
    turn: theirs ? "them" : moved ? (at === 4 ? "none" : "us") : (c.turn ?? (at === 0 || at === 4 ? "none" : "us")),
    next: moved ? "" : c.next,
    due: theirs ? addDays(today, 7) : moved ? "" : (c.due ?? ""),
    notes: c.notes ?? "",
    asked: c.asked ? String(c.asked) : "",
    no: c.no ? String(c.no) : "",
    joined: "",
    kind: person ? "monthly" : "once",
    amount: person ? String(f.plan.gift) : "",
    paid: "no", // a yes isn't money yet
    from: today,
    brings: c.brings ?? "",
  };
}

/** What a goal asks: that depends on who scored. */
function goal(f: Funding, c: Contact, a: Answers, today: string) {
  const gifts = f.gifts.filter((g) => g.contact === c.id);
  if (c.captain) return field("brings", "What did you agree?", a.brings, 'placeholder="All the gear for the season"');
  if (c.route === "network") {
    return `${choice("kind", "What do they give?", [["monthly", "Every month"], ["once", "Once"]], a.kind)}
      ${euros("amount", a.kind === "monthly" ? "How much a month, in euros?" : "How much, in euros?", a.amount)}
      ${paid(a, a.kind === "monthly" ? "First payment" : "Is it in the bank?", "Not yet", today)}`;
  }
  if (c.route === "parents" || c.route === "door") {
    return `<div class="pair">${field("asked", "How many did you ask?", a.asked, 'inputmode="numeric" placeholder="0"')}${field("no", "How many said no?", a.no, 'inputmode="numeric" placeholder="0"')}</div>
      <label class="field"><span>Who joined${gifts.length ? " as well" : ""}? One per line</span><textarea name="joined" rows="3" placeholder="Sanne&#10;Joris 25" spellcheck="false">${esc(a.joined)}</textarea></label>
      <p class="hint" data-joined>${joinedHint(a.joined, f.plan.gift)}</p>
      ${a.joined.trim() ? paid(a, "First payment", "Not yet", today) : ""}
      ${gifts.length ? `<details><summary>${gifts.length} joined before</summary>${giftList(gifts, today)}</details>` : ""}`;
  }
  return `${gifts.length ? giftList(gifts, today) : ""}
    ${euros("amount", gifts.length ? "Something new as well? In euros" : "What do they give, in euros?", a.amount)}
    ${!gifts.length || a.amount.trim() ? choice("kind", "How?", [["once", "One-off"], ["monthly", "Every month"], ["collection", "Collection"]], a.kind) + paid(a, "Is it in the bank?", "Promised", today) : ""}`;
}

/** Reads back who joined, so a typing mistake shows before it's saved. */
export function joinedHint(text: string, usual: number) {
  const people = parseJoined(text, usual);
  if (!people.length) return `${eur(usual)} a month, unless you write an amount behind the name. Only know how many? Type the number.`;
  const total = people.reduce((n, p) => n + p.amount, 0);
  return `${people.length === 1 ? "1 person" : `${people.length} people`}, ${eur(total, true)} a month together.`;
}

const placeOf = (stage: Contact["stage"]) => (stage === "out" ? "Said no" : STAGES[stage]);

/** The earlier steps, newest first. */
function buildUp(c: Contact) {
  const steps = [...(c.history ?? [])].reverse();
  if (!steps.length) return "";
  const item = (h: (typeof steps)[number]) =>
    `<li><b>${formatDate(h.date, { day: "numeric", month: "short" })}</b><span>${placeOf(h.stage)}${h.next ? `: ${esc(h.next)}` : ""}</span></li>`;
  return `<div class="buildup"><h3>The build-up</h3><ol class="num">${steps.slice(0, 3).map(item).join("")}</ol>
    ${steps.length > 3 ? `<details><summary>And ${steps.length - 3} earlier</summary><ol class="num">${steps.slice(3).map(item).join("")}</ol></details>` : ""}</div>`;
}

export function contactCard(f: Funding, c: Contact, a: Answers, today: string) {
  const label = c.captain ? "Captain, brings the gear" : routeLabel[c.route];
  const notes = `<label class="field"><span>Notes</span><textarea name="notes" rows="2" placeholder="Anything to remember">${esc(a.notes)}</textarea></label>`;
  if (isLocked(f, c) && c.stage !== "out") {
    return `<form class="card" data-form="contact">${title(label, a.name)}
      <p>Businesses come on the pitch once the foundation is registered.</p>${notes}
      <button class="btn">Save</button>${links(link("remove", "Remove"), closeLink)}</form>`;
  }
  const stage = Number(a.stage);
  const freeArmband = !captain(f) && (c.route === "clubs" || c.route === "business") && c.stage !== "out";
  return `<form class="card" data-form="contact" novalidate>${title(label, a.name)}
    ${c.stage === "out" ? "<p>Said no. Changed their mind? Put them back on the pitch.</p>" : ""}
    ${choice("stage", "Where are they now?", STAGES.map((s, i) => [String(i), s]), a.stage, "stages")}
    ${stage === 4 ? goal(f, c, a, today) : ""}
    ${turn(a, today, stage === 0 || stage === 4)}
    ${notes}
    <p class="wrong" role="alert" hidden></p>
    <button class="btn">${c.stage === "out" ? "Back in the game" : "Play on"}</button>
    ${links(c.stage !== "out" && c.id !== "door" && link("no", "They said no"), ROUTES[c.route].side === "sponsors" && !c.captain && link("lead", "People and calls"), freeArmband && link("armband", "Give them the armband"), c.id !== "door" && link("remove", "Remove"), closeLink)}
    ${buildUp(c)}
  </form>`;
}

// ---------- The other cards next to the pitch ----------

export function networkCard(f: Funding, today: string) {
  const gifts = f.gifts.filter((g) => g.route === "network" && (g.kind === "monthly" || g.asked));
  return `<div class="card"><div class="head"><p class="label">Supporters</p><h2>Own network</h2></div>
    <p>Everyone you know who said yes. Click a name to change it, or when the first payment is in.</p>
    ${giftList(gifts, today)}
    <button type="button" class="btn" data-do="donor">Someone else said yes</button>${links(closeLink)}</div>`;
}

/** Everyone at one spot, when there are too many shirts to draw. */
export const moreCard = (label: string, title: string, list: { id: string; name: string; text: string }[]) =>
  `<div class="card"><div class="head"><p class="label">${label}</p><h2>${title}</h2></div>
    <ul class="gifts">${list.map((s) => `<li><button type="button" data-open="${s.id}" data-kind="contact"><b>${esc(s.name)}</b><span>${esc(s.text)}</span></button></li>`).join("")}</ul>${links(closeLink)}</div>`;

export const newAnswers = (): Answers => ({ name: "", who: "club", parents: "on", sponsor: "on", next: "", due: "" });

export function newCard(a: Answers, today: string) {
  const tick = (name: string, text: string) =>
    `<label><input type="checkbox" name="${name}" ${a[name] ? "checked" : ""}><span>${text}</span></label>`;
  return `<form class="card" data-form="new" novalidate>${`<div class="head"><p class="label">On the bench</p><h2>New signing</h2></div>`}
    ${field("name", "Name", a.name, "required")}
    ${choice("who", "Who are they?", [["person", "A person"], ["club", "A club"], ["business", "A business"]], a.who)}
    ${a.who === "club" ? `<fieldset class="choice ticks"><legend>What could they bring?</legend><div>${tick("parents", "Their parents")}${tick("sponsor", "A sponsor deal")}</div></fieldset>` : ""}
    ${field("next", "What's the first step?", a.next, `placeholder="${a.who === "club" ? "Call the youth coordinator" : a.who === "person" ? "Ask if they want to join" : "Find out who to talk to"}"`)}
    ${a.next.trim() ? when("due", "When?", a.due, [["Today", today], ["This week", friday(today)], ["Next week", friday(addDays(friday(today), 3))]]) : ""}
    <p class="wrong" role="alert" hidden></p>
    <button class="btn">Put them on the bench</button>${links(closeLink)}</form>`;
}

// ---------- The cards on top of the page ----------

export const giftAnswers = (g: Gift, today: string): Answers => ({
  name: g.name, amount: String(g.amount).replace(".", ","), paid: g.from ? "yes" : "no", from: g.from ?? today,
});

export function giftCard(f: Funding, g: Gift, a: Answers, today: string) {
  const through = f.contacts.find((c) => c.id === g.contact)?.name;
  const what = { monthly: isDonor(g) ? "Monthly donor" : "Monthly deal", once: "One-off gift", collection: "Collection" }[g.kind];
  const from = through && through !== g.name ? `through ${through}` : ROUTES[g.route].name.toLowerCase();
  const gone = stopped(g, today);
  const paidBefore = g.kind === "monthly" && !!g.from && g.from < today;
  return `<form class="card" data-form="gift" novalidate>${title(`${what}, ${esc(from)}`, a.name, "No name yet")}
    ${gone ? `<p>Stopped. The last day that counted was ${formatDate(g.until!, { day: "numeric", month: "long" })}.</p>` : ""}
    ${euros("amount", g.kind === "monthly" ? "Every month, in euros" : "In euros", a.amount)}
    ${paidBefore ? '<p class="hint">A new amount counts from today. What was already paid stays as it was.</p>' : ""}
    ${paid(a, g.kind === "monthly" ? "First payment" : "Is it in the bank?", g.kind === "monthly" ? "Not yet" : "Promised", today)}
    <p class="wrong" role="alert" hidden></p>
    <button class="btn">Save</button>
    ${links(g.kind === "monthly" && !!g.from && (gone ? link("resume", "They're back") : link("stop", "They stopped")), link("remove-gift", "Remove"), closeLink)}
  </form>`;
}

export const moneyAnswers = (card: Extract<Card, { kind: "money" }>, today: string, f: Funding): Answers => ({
  name: "", route: card.route ?? (card.monthly ? "parents" : "network"), contact: "", kind: card.monthly ? "monthly" : "once",
  amount: card.monthly ? String(f.plan.gift) : "", paid: card.monthly ? "no" : "yes", from: today,
});

export function moneyCard(f: Funding, card: Extract<Card, { kind: "money" }>, a: Answers, today: string) {
  const routes = (Object.keys(ROUTES) as Route[])
    .filter((id) => !card.monthly || ROUTES[id].side === "supporters")
    .map((id): Option => [id, ROUTES[id].name]);
  const clubs = f.contacts.filter((c) => c.route === "parents");
  return `<form class="card" data-form="money" novalidate>
    <div class="head"><p class="label">${card.monthly ? "Monthly donor" : "In the bank"}</p><h2>${card.monthly ? "Someone said yes" : "Money in"}</h2></div>
    ${field("name", "From whom?", a.name)}
    ${card.route ? "" : choice("route", "Through", routes, a.route)}
    ${a.route === "parents" && clubs.length ? `<label class="field"><span>Which club?</span><select name="contact"><option value="">No idea</option>${clubs.map((c) => `<option value="${c.id}" ${c.id === a.contact ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>` : ""}
    ${card.monthly ? "" : choice("kind", "How?", [["once", "One-off"], ["monthly", "Every month"], ["collection", "Collection"]], a.kind)}
    ${euros("amount", a.kind === "monthly" ? "How much a month, in euros?" : "How much, in euros?", a.amount)}
    ${paid(a, a.kind === "monthly" ? "First payment" : "Is it in the bank?", a.kind === "monthly" ? "Not yet" : "Promised", today)}
    <p class="wrong" role="alert" hidden></p>
    <button class="btn">Add</button>${links(closeLink)}</form>`;
}

export function bankCard(n: Numbers, a: Answers) {
  const real = parseAmount(a.amount) ?? (/^\s*0\s*$/.test(a.amount) ? 0 : null);
  const gap = real == null ? null : Math.round((real - n.bank) * 100) / 100;
  return `<form class="card" data-form="bank" novalidate>
    <div class="head"><p class="label">Here it says ${eur(n.bank, true)}</p><h2>What does the bank say?</h2></div>
    ${euros("amount", "The balance today, in euros", a.amount)}
    <p class="hint" data-gap>${gap ? `That's ${eur(Math.abs(gap), true)} ${gap < 0 ? "less" : "more"}. The difference becomes its own line: costs and corrections.` : gap === 0 ? "That's the same. Nothing to correct." : "For example because of payment costs. The difference becomes its own line."}</p>
    <p class="wrong" role="alert" hidden></p>
    <button class="btn">Correct it</button>${links(closeLink)}</form>`;
}

export const expenseAnswers = (e: Expense | null, today: string): Answers => ({
  amount: e ? String(e.amount).replace(".", ",") : "", category: e?.category ?? "", name: e?.name ?? "", date: e?.date ?? today,
});

export function expenseCard(isNew: boolean, a: Answers, today: string) {
  return `<form class="card" data-form="expense" novalidate>
    <div class="head"><p class="label">From the bank</p><h2>Money out</h2></div>
    ${choice("category", "What was it for?", COSTS.map((c): Option => [c, c]), a.category)}
    ${field("name", "What exactly?", a.name, 'placeholder="Bread and fruit"')}
    ${euros("amount", "How much, in euros?", a.amount)}
    ${when("date", "On which day?", a.date, [["Today", today], ["Yesterday", addDays(today, -1)]], today)}
    <p class="wrong" role="alert" hidden></p>
    <button class="btn">${isNew ? "Add" : "Save"}</button>${links(!isNew && link("remove-expense", "Remove"), closeLink)}</form>`;
}

export const stepAnswers = (s: Step): Answers => ({ turn: s.turn ?? "us", next: s.next, due: s.due ?? "" });

export function stepCard(f: Funding, s: Step, a: Answers, today: string) {
  const isCurrent = currentStep(f.opening)?.id === s.id;
  return `<form class="card" data-form="step" novalidate>
    <div class="head"><p class="label">Before anyone can play</p><h2>${esc(s.name)}</h2></div>
    ${isCurrent ? "" : "<p>This comes after the step before it.</p>"}
    <button type="button" class="btn" data-do="step-done">It's done</button>
    ${turn(a, today, false)}
    <button class="btn line">Save</button>${links(closeLink)}</form>`;
}

/** "Tuesday", or how many days the ball has been waiting. */
export function waitingLabel(due: string | null, waiting: number | null, today: string): { big: string; small: string } {
  if (due) {
    const late = -days(today, due);
    if (late > 0) return { big: String(late), small: late === 1 ? "day late" : "days late" };
    return { big: "", small: dayName(due, today) };
  }
  return waiting ? { big: String(waiting), small: waiting === 1 ? "day" : "days" } : { big: "", small: "Now" };
}
