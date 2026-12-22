// The parts of the page around the pitch: the headline, whose ball it is, the bank, the monthly
// donors, the match stats and the steps. They only show; the cards are in cards.ts.
import { waitingLabel } from "./cards";
import {
  ROUTES, captain, currentStep, dayName, eur, everyEuro, formatDate, isDonor, isRegistered, stopped, sum,
  type Ball, type Funding, type Gift, type Line, type Numbers, type Side,
} from "./numbers";
import { ball, esc } from "./pitch";

const dot = '<span class="dot">.</span>';
/** "1 March", which stays on one line. */
const day = (date: string) => formatDate(date, { day: "numeric", month: "long" }).replace(" ", "\u00a0");
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------- The first screen ----------

function headline(n: Numbers) {
  const count = n.us.length;
  if (count) return `${WORDS[count] ?? count} ball${count > 1 ? "s" : ""} at your feet`;
  return n.them.length ? "Everyone else has the ball" : "The ball is on the spot";
}

/** The tabs, and Undo: that works on all of them. */
export type Tab = "funding" | "finances" | "sponsors";

export function tabs(f: Funding, today: string, hour: number, undo: string | null, on: Tab) {
  const part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const tab = (to: Tab, text: string) => `<a href="#${to}" ${to === on ? 'aria-current="page"' : ""}>${text}</a>`;
  return `<img src="/images/logo-128.png" alt="Samba Street" width="40" height="40">${tab("sponsors", "Sponsors")}${tab("funding", "Funding")}${tab("finances", "Finances")}
    <p>${undo ? `<button type="button" data-do="undo" title="Undo: ${esc(undo)}">Undo</button>` : ""}Good ${part}, ${esc(f.name)}. It's ${formatDate(today, { weekday: "long", day: "numeric", month: "long" })}.</p>`;
}

/** `goal` is who just scored: that's the headline until the next click. */
export function top(f: Funding, n: Numbers, goal: string | null) {
  const kickoff =
    n.daysLeft > 0 ? [plural(n.daysLeft, "day"), "to kick-off"]
    : n.daysLeft === 0 ? ["Today", "is kick-off"]
    : [plural(-n.daysLeft, "day"), "since kick-off"];
  return `<h1>${goal ? `Goal! ${esc(goal)}` : headline(n)}${dot}</h1>
    <div class="figs num">
      <a href="#twelfth-man"><b>${n.paying.length} of ${f.plan.donors}</b><span>monthly donors</span></a>
      <a href="#bank"><b>${eur(n.bank)}</b><span>in the bank${n.saved === n.bank ? `, of ${eur(n.goal)}` : ""}</span></a>
      <div><b>${kickoff[0]}</b><span>${kickoff[1]}</span></div>
    </div>`;
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const open = (b: Ball) => `data-open="${b.id}" data-kind="${b.kind}"`;

/** "Your ball" and "Their ball". With `all`, nothing is left out. */
export function lists(n: Numbers, today: string, all: boolean) {
  const most = all ? Infinity : n.them.length ? 5 : 7;
  const mine = (b: Ball) => {
    const { big, small } = b.back ? waitingLabel(null, b.waiting, today) : waitingLabel(b.due, b.waiting, today);
    const [first, second] = b.back
      ? ["No answer yet, ask again", `${b.name}: ${lower(b.next)}`]
      : [b.next || "Decide the next step", b.name];
    return `<li><button type="button" ${open(b)}><span class="day num${big ? "" : " word"}">${big}${big ? `<small>${small}</small>` : small}</span><span><b>${esc(first)}</b>${esc(second)}</span></button></li>`;
  };
  const line = (b: Ball, note: string) =>
    `<li><button type="button" ${open(b)}><b>${esc(b.name)}</b> · ${esc(lower(b.next || "has the ball"))}${note ? `, <span class="keep">${note}</span>` : ""}</button></li>`;
  const rest = (total: number, shown: number) =>
    total > shown ? `<li><button type="button" data-do="all">And ${total - shown} more</button></li>` : "";
  const theirs = all ? Infinity : n.us.length > 4 ? 3 : 4;
  return `<aside class="list">
    <h2>${ball()}Your ball</h2>
    <ol class="mine">${n.us.slice(0, most).map(mine).join("") || `<li><p>Nothing this week. Sit back and watch.</p></li>`}${rest(n.us.length, most)}</ol>
    ${n.later.length ? `<h3>Later</h3><ul class="small num">${n.later.slice(0, all ? Infinity : 2).map((b) => line(b, dayName(b.due!, today))).join("")}${rest(n.later.length, all ? Infinity : 2)}</ul>` : ""}
    <h3>Their ball</h3>
    <ul class="small num">${n.them.slice(0, theirs).map((b) => line(b, b.waiting ? plural(b.waiting, "day") : "")).join("") || "<li><p>Nobody. It's all up to you.</p></li>"}${rest(n.them.length, theirs)}</ul>
  </aside>`;
}

// ---------- The bank: a pitch where the halfway line is half of the goal ----------

function bankTitle(n: Numbers) {
  if (n.saved >= n.goal) return "It's in";
  if (!n.beforeHalf) return `${eur(Math.ceil(n.toGoal))} from goal`;
  return n.saved >= n.half ? "Over the halfway line" : `${eur(Math.ceil(n.toHalf))} from the halfway line`;
}

function bankText(f: Funding, n: Numbers) {
  const half = day(f.plan.half);
  const kickoff = day(f.plan.kickoff);
  const before = n.daysLeft > 0;
  const atKickoff = !before ? "" : n.toFind
    ? `If nothing changes there's ${eur(n.onKickoff)} on ${kickoff}, so ${eur(Math.ceil(n.toFind))} is still to find.`
    : `If nothing changes there's ${eur(n.onKickoff)} on ${kickoff}: enough.`;
  if (n.saved >= n.goal) {
    return `${eur(n.saved)} is in the bank${n.saved === n.bank ? "" : " or already paid"}${before ? ", before the season has even started" : ""}. Everything it has to pay for is covered.`;
  }
  if (!n.beforeHalf) {
    const enough = n.onHalf >= n.half;
    return `On ${half} there was ${eur(n.onHalf)}, so door-to-door ${enough ? "stays on the bench" : "comes on"}. ${before ? atKickoff : n.daysLeft ? `Kick-off was on ${kickoff}.` : "Kick-off is today."}`;
  }
  if (n.saved >= n.half) return `Door-to-door stays on the bench. ${atKickoff}`;
  if (!n.onHalf) {
    const money = f.opening.find((s) => s.id === "bank")?.done ? "" : " Until there's a bank account it stays on the spot.";
    return `Halfway is ${eur(n.half)}, and the ball has to be over the line on ${half}.${money}`;
  }
  return n.onHalf >= n.half
    ? `If nothing changes there's ${eur(n.onHalf)} on ${half}: over the line, so door-to-door stays on the bench. ${atKickoff.replace("If nothing changes there's", "That makes")}`
    : `If nothing changes there's ${eur(n.onHalf)} on ${half}, and door-to-door comes on. On ${kickoff} it would be ${eur(n.onKickoff)}, so ${eur(Math.ceil(n.toFind))} is still to find.`;
}

const stripes = "repeating-linear-gradient(115deg, #a39d8f 0 1.5px, transparent 1.5px 7px)";

export function bank(f: Funding, n: Numbers, today: string, all: boolean) {
  const part = (amount: number) => (Math.min(Math.max(amount, 0), n.goal) / n.goal) * 100;
  // Costs come off the last part, so the colours always end where the ball is.
  const now = part(n.saved);
  const supporters = Math.min(part(n.supporters), now);
  const sponsors = Math.min(part(n.supporters + n.sponsors), now) - supporters;
  const extra = now - supporters - sponsors; // only when a correction adds money
  const coming = Math.max(0, part(n.onKickoff) - now);

  // The labels above the pitch move aside when the ball gets close to them.
  const near = Math.abs(now - 50) < 8;
  const label = (at: number, side: string, title: string, text: string, color = "") =>
    `<p class="tag ${side}" style="left:${at}%;${color}"><b>${title}</b>${text}</p>`;
  const nowTag = !n.saved ? "" : now >= 100 ? label(100, "end", eur(n.saved), n.saved === n.bank ? "now" : "saved or paid", "color:var(--accent)")
    : label(now, near ? (now < 50 ? "end" : "start") : now > 87 ? "end" : now < 4 ? "start" : "", eur(n.saved), n.saved === n.bank ? "now" : "saved or paid", "color:var(--accent)");
  const lines = everyEuro(f, today);
  const most = 6;

  return `<div class="two">
      <h2 class="big">${bankTitle(n)}${dot}</h2>
      <p>${bankText(f, n)}</p>
    </div>
    <div class="strip num">
      <div class="fill" style="left:0;width:${supporters}%;background:var(--accent);color:#fff">${supporters > 18 ? `<span class="in">Supporters<br>${eur(n.supporters)}</span>` : ""}</div>
      <div class="fill" style="left:${supporters}%;width:${sponsors}%;background:var(--sun)">${sponsors > 10 ? `<span class="${supporters < 9 ? "in" : ""}">Sponsors<br>${eur(n.sponsors)}</span>` : ""}</div>
      <div class="fill" style="left:${supporters + sponsors}%;width:${extra}%;background:#a39d8f"></div>
      <div class="fill" style="left:${now}%;width:${coming}%;background:${stripes}"></div>
      <svg class="lines" viewBox="0 0 1330 210" preserveAspectRatio="none" aria-hidden="true"><path d="M8 8 H1322 V202 H8 Z M665 8 V202 M8 46 H104 V164 H8 M1322 46 H1226 V164 H1322" fill="none" stroke="#fff" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>
      <i class="circle"></i>
      ${ball("ball", `left:${Math.max(0.6, now)}%`)}
      ${nowTag}
      ${label(50, near && now !== 50 ? (now < 50 ? "start" : "end") : "", eur(n.half), day(f.plan.half))}
      ${now > 87 ? "" : label(100, "end", eur(n.goal), day(f.plan.kickoff))}
    </div>
    <div class="under num">${f.plan.pays.map((p) => `<p style="flex:${p.amount} 1 0">${esc(p.name)} <span>${eur(p.amount)}</span></p>`).join("")}</div>
    <p class="keys num"><span><i class="green"></i>Supporters ${eur(n.supporters)}</span><span><i class="yellow"></i>Sponsors ${eur(n.sponsors)}</span>${n.corrections ? `<span><i class="grey"></i>Costs and corrections ${eur(n.corrections, true)}</span>` : ""}${n.otherCosts ? `<span><i class="grey"></i>Spent on other things ${eur(-n.otherCosts, true)}</span>` : ""}${n.daysLeft > 0 ? `<span><i style="background:repeating-linear-gradient(115deg, #a39d8f 0 1.5px, transparent 1.5px 4.5px)"></i>Still coming before ${day(f.plan.kickoff)} if nothing changes ${eur(Math.max(0, n.onKickoff - n.saved))}</span>` : ""}</p>
    <div class="bar">
      <h3 class="mid">Every euro${dot}</h3>
      <p><a class="btn-line" href="#finances">What went out</a><button type="button" class="btn-line" data-do="money">Money in</button><button type="button" class="btn-line" data-do="correct">Correct the bank amount</button></p>
    </div>
    ${lines.length
      ? `<table class="euros num"><thead><tr><th>When</th><th>From</th><th>How</th><th>Amount</th></tr></thead><tbody>${(all ? lines : lines.slice(0, most)).map((l) => euroLine(l, today)).join("")}</tbody></table>
        ${lines.length > most ? `<p class="more"><button type="button" data-do="all-euros">${all ? "Show less" : `Show all ${lines.length}`}</button></p>` : ""}`
      : "<p class='nothing'>Nothing yet. The first euro gets the best spot on the list.</p>"}`;
}

const key = (side: Side | null) => (side ? `<i class="${side === "supporters" ? "green" : "yellow"}"></i>` : '<i class="grey"></i>');

function euroLine(l: Line, today: string) {
  const planned = l.gift?.from && l.gift.from > today ? `Planned for ${day(l.gift.from)}` : "Promised";
  const date = l.date ? (l.month ? formatDate(l.date, { month: "long" }) : day(l.date)) : planned;
  const name = esc(l.name || "No name yet");
  return `<tr${l.date ? "" : ' class="open"'}>
    <td>${date}</td>
    <td>${key(l.side)}${l.gift ? `<button type="button" data-gift="${l.gift.id}">${name}</button>` : name}</td>
    <td>${l.date || !l.gift ? l.what : `<button type="button" class="now" data-in="${l.gift.id}">It's in</button>`}${l.correction ? ` <button type="button" class="undo" data-correction="${l.correction}">Remove</button>` : ""}</td>
    <td>${eur(l.amount, true)}</td></tr>`;
}

// ---------- The twelfth man: everyone who gives every month ----------

export function twelfthMan(f: Funding, n: Numbers, today: string) {
  const each = sum(n.paying, (g) => g.amount);
  const full = f.plan.donors * f.plan.gift;
  const text = n.paying.length
    ? `${plural(n.paying.length, "person gives", "people give")} ${eur(each, true)} a month together. With ${f.plan.donors} it's about ${eur(full)}.`
    : n.saidYes.length ? `${plural(n.saidYes.length, "person", "people")} said yes. Tick a square when someone's first payment is in: after that it counts every month by itself.` : "Everyone who gives every month gets a place here.";
  const row = (g: Gift, pays: boolean) =>
    `<li><button type="button" class="tick${pays ? " on" : ""}" ${pays ? `data-gift="${g.id}"` : `data-in="${g.id}"`} aria-label="${pays ? `${esc(g.name || "No name yet")} pays every month` : `First payment of ${esc(g.name || "no name yet")} is in`}" title="${pays ? "Pays every month" : "Click when the first payment is in"}"></button><button type="button" data-gift="${g.id}"><b>${esc(g.name || "No name yet")}</b><span>${eur(g.amount, true)}${pays ? "" : g.from ? `, from ${formatDate(g.from, { day: "numeric", month: "short" })}` : ", said yes"}</span></button></li>`;
  const byDate = (a: Gift, b: Gift) => (a.from ?? a.yes).localeCompare(b.from ?? b.yes);
  const gone = f.gifts.filter((g) => isDonor(g) && stopped(g, today));
  return `<div class="two"><h2 class="big">The twelfth man${dot}</h2><p>${text}</p></div>
    <ul class="fans num">${[...n.paying].sort(byDate).map((g) => row(g, true)).join("")}${[...n.saidYes].sort(byDate).map((g) => row(g, false)).join("")}</ul>
    <p class="keys num"><span><i class="tick on"></i>Pays every month</span><span><i class="tick"></i>Said yes, not paying yet</span><span>${n.left ? `${plural(n.left, "place")} left` : "Sold out"}</span><button type="button" class="btn-line" data-do="donor">Someone said yes</button></p>
    ${gone.length ? `<p class="gone">Stopped: ${gone.map((g) => `<button type="button" data-gift="${g.id}">${esc(g.name || "No name yet")}</button>`).join(", ")}</p>` : ""}`;
}

// ---------- Match stats ----------

export function stats(n: Numbers) {
  const { supporters: a, sponsors: b } = n.total;
  const row = (name: string, left: number, right: number, show: (x: number) => string = String) => {
    const most = Math.max(left, right) || 1;
    const half = (value: number, color: string) =>
      `<div class="half"><span class="n">${show(value)}</span><span class="track"><i style="width:${(Math.max(0, value) / most) * 100}%;background:var(${color})"></i></span></div>`;
    return `<div class="stat num">${half(left, "--accent")}<span class="name">${name}</span>${half(right, "--sun")}</div>`;
  };
  const rate = (t: typeof a) => (t.asked ? (t.yes / t.asked) * 10 : 0);
  const table = (side: Side) =>
    `<table class="num"><thead><tr><th></th><th>Asked</th><th>Yes</th><th>Thinking</th><th>No</th><th>Raised</th><th>Per ask</th></tr></thead><tbody>${n.routes
      .filter((r) => r.side === side)
      .map((r) => `<tr><td>${r.name}</td><td>${r.asked}</td><td>${r.yes}</td><td>${r.thinking}</td><td>${r.no}</td><td>${eur(r.raised)}</td><td>${r.asked ? eur(r.perAsk) : "–"}</td></tr>`)
      .join("")}</tbody></table>`;
  const lesson = !n.left
    ? "Every place is taken."
    : n.askParents
      ? `One in ${n.parentsRate} parents says yes. For the last ${plural(n.left, "donor")}, ask about ${n.askParents} more.`
      : `${plural(n.left, "donor")} to go. After the first parents' evening, this says how many parents you need to ask.`;
  return `<h2 class="big">Match stats${dot}</h2>
    <div class="stats">
      <div class="teams"><p>Supporters<small>${ROUTES.network.name}, club parents, door-to-door</small></p><span class="vs">so far</span><p>Sponsors<small>Clubs and businesses</small></p></div>
      ${row("Asked", a.asked, b.asked)}
      ${row("Said yes", a.yes, b.yes)}
      ${row("Yes for every 10 asked", rate(a), rate(b), (x) => (x ? x.toFixed(1) : "0"))}
      ${row("Raised", a.raised, b.raised, (x) => eur(x))}
      ${row("Raised per ask", a.perAsk, b.perAsk, (x) => eur(x))}
      ${row("Every month", a.everyMonth, b.everyMonth, (x) => eur(x))}
    </div>
    <div class="routes">${table("supporters")}${table("sponsors")}</div>
    <p class="lesson">${lesson}</p>`;
}

// ---------- The captain, the order things open up, and the substitute ----------

const done = (date: string) => `<span class="done">${day(date)}</span>`;
/** In a sentence: "today", "on Tuesday", "on 4 January", "3 days late". */
const onDay = (date: string, today: string) => {
  const name = dayName(date, today);
  return /^(Today|Tomorrow)$|late$/.test(name) ? lower(name) : `on ${name.replace(" ", "\u00a0")}`;
};

export function last(f: Funding, n: Numbers, today: string, pictures: { kit: string; boots: string }) {
  const boss = captain(f);
  const steps = boss?.steps ?? [];
  const now = currentStep(steps);
  const gone = f.contacts.find((c) => c.captain && c.stage === "out");
  const captainText = boss
    ? `<p class="sub">${esc(boss.name)} ${boss.stage === 4 ? `brings ${esc(lower(boss.brings || "the gear"))}` : "could bring the gear"}. Doesn't count towards the ${eur(n.goal)}.</p>`
    : `<p class="sub">The armband is free${gone ? `: ${esc(gone.name)} said no` : ""}.</p>`;
  const captainSteps = boss
    ? `<ul class="steps num">${steps.map((s) => `<li class="${s.done ? "" : s === now ? "now" : "wait"}"><button type="button" data-gear="${s.id}" title="${s.done ? "Click if it isn't done after all" : "Click when it's done"}">${esc(s.name)}${s.done ? done(s.done) : s === now ? `<span class="flag"><i>${boss.turn === "us" && boss.due ? dayName(boss.due, today) : "Now"}</i><i>Done?</i></span>` : ""}</button></li>`).join("")}</ul>`
    : "<p>Whoever pays for the gear wears it. Open the card of a club or business on the pitch to hand it over.</p>";

  const step = currentStep(f.opening);
  const opened = isRegistered(f);
  const waits = (i: number) => `<span>After the ${lower(f.opening[i - 1]?.name ?? "step before")}</span>`;
  const door = f.contacts.find((c) => c.id === "door");
  const enough = n.beforeHalf ? n.saved >= n.half : n.onHalf >= n.half;
  const substitute = n.beforeHalf
    ? enough ? `Not needed: there's more than ${eur(n.half)} in the bank.` : `Comes on if there's less than ${eur(n.half)} on ${day(f.plan.half)}.`
    : enough ? "Stays on the bench."
      : door?.stage ? "On the pitch." : `Can come on: on ${day(f.plan.half)} there was ${eur(n.onHalf)}, not ${eur(n.half)}.`;
  return `<div>
      <h2 class="mid">The captain${dot}</h2>${captainText}
      <div class="cap"><img src="${pictures.kit}" alt="The home shirt of Samba Street">${captainSteps}</div>
    </div>
    <div>
      <h2 class="mid">Before anyone can play${dot}</h2>
      <p class="sub">In this order.</p>
      <ul class="steps num">${f.opening.map((s, i) => `<li class="${s.done ? "" : s === step ? "now" : "wait"}"><button type="button" ${s.done ? `data-undone="${s.id}" title="Click if it isn't done after all"` : `data-open="${s.id}" data-kind="step"`}>${esc(s.name)}${s.done ? done(s.done) : s === step ? `<span class="flag"><i>${s.turn === "them" ? `With ${esc(lower(s.who ?? "them"))}` : "Your ball"}</i></span>` : waits(i)}</button></li>`).join("")}
        <li class="${opened ? "" : "wait"}"><p>Businesses${opened ? `<span class="done">Open since ${day(opened)}</span>` : `<span>After the registration</span>`}</p></li></ul>
    </div>
    <div>
      <h2 class="mid">The substitute${dot}</h2>
      <p class="sub">Door-to-door.</p>
      <img class="boots" src="${pictures.boots}" alt="" loading="lazy">
      <p>${substitute}${door?.next && door.turn ? ` ${door.turn === "us" ? `First: ${esc(lower(door.next))}${door.due ? `, ${onDay(door.due, today)}` : ""}.` : `${esc(door.next)}.`}` : ""}</p>
      ${door ? '<p class="more"><button type="button" data-open="door" data-kind="contact">Open the card</button></p>' : ""}
    </div>`;
}
