// The funding dashboard in the browser: it shows everything, reacts to clicks and drags, and
// saves every change. The sums are in numbers.ts, the drawings in pitch.ts, the cards in cards.ts,
// and where the data is kept in store.ts.
import * as cards from "./cards";
import type { Answers, Card } from "./cards";
import * as crm from "./crm";
import * as leads from "./leads";
import {
  ROUTES, STAGES, addDays, changeAmount, currentStep, eur, formatDate, isDonor, isLocked, numbers, parseAmount, parseJoined, resumeGift,
  stopGift, stopped, sum, today,
  type Club, type Contact, type Funding, type Gift, type Numbers, type Outcome, type Route, type Step, type Template,
} from "./numbers";
import { entries, firstMonth, monthOf, spreadsheet } from "./ledger";
import { chip, esc, moreChip, newChip, pitch, stageAt, zoneNames, type Shirt } from "./pitch";
import * as sections from "./sections";
import type { Tab } from "./sections";
import * as statement from "./statement";
import { openStore, type Store } from "./store";

const UNSAVED = "samba-funding-unsaved";
const OPEN = "samba-funding-open";

const root = document.getElementById("funding")!;
const part = (id: string) => document.getElementById(id)!;
const dialog = part("card") as HTMLDialogElement;
const notice = part("notice");

let store: Store;
let data: Funding;
let now = today();
/** The open card next to the pitch, and the one on top of the page. */
let side: { card: Card; answers: Answers } | null = null;
let modal: { card: Card; answers: Answers } | null = null;
/** Who just scored: that's the headline until the next click. */
let scored: string | null = null;
let showAll = false;
let showAllEuros = false;
/** Which tab: Sponsors opens first, #finances is Finances, and #funding or a part of it (#bank) is Funding. */
const tabOf = (hash: string): Tab => (hash === "#finances" ? "finances" : hash === "#sponsors" || !hash || hash === "#" ? "sponsors" : "funding");
/** The Finances tab: which month, and what the list shows. */
const view: statement.View = { month: monthOf(now), filter: { side: "", category: "", search: "" }, open: {}, people: null };
/** The Sponsors tab: what the list shows, and who's in the middle of the line-up with their answers. */
const crmView: crm.CrmView = { filter: "", club: "", search: "", open: {}, prio: {}, skipped: [], current: null };
let how: { card: Card; answers: Answers } | null = null;

const newId = () => crypto.randomUUID().slice(0, 8);
const contactOf = (id: string) => data.contacts.find((c) => c.id === id);
const giftOf = (id: string) => data.gifts.find((g) => g.id === id);

// ---------- Saving ----------

const undoList: { data: Funding; what: string }[] = [];

/** Every change goes through here: it can be undone, it shows, and it's saved. */
function change(what: string, edit: (f: Funding) => void, goal: string | null = null) {
  undoList.push({ data: structuredClone(data), what });
  if (undoList.length > 50) undoList.shift();
  scored = goal;
  edit(data);
  render();
  save();
}

function undo() {
  const last = undoList.pop();
  if (!last) return;
  // The version number belongs to the file, not to the moment we go back to.
  data = { ...last.data, rev: data.rev };
  side = modal = scored = null;
  render();
  save();
}

let saving = false;
let saveAgain = false;
async function save() {
  // One at a time, so a later change can never be overtaken by an earlier one.
  if (saving) return void (saveAgain = true);
  saving = true;
  try {
    do {
      saveAgain = false;
      // If it goes wrong, the change is still here after the page reloads.
      localStorage.setItem(UNSAVED, JSON.stringify(data));
      const result = await store.save(data);
      localStorage.removeItem(UNSAVED);
      if ("current" in result) {
        use(result.current);
        tell("You changed something in another window. This is the latest version, without your last click here.");
        return;
      }
      if ("refused" in result) return tell(result.refused, true);
      data.rev = result.rev;
      // Everything is one document in the database, and that can't be bigger than 1 MB.
      tell(JSON.stringify(data).length > 800e3 ? "The data is close to the database's limit of 1 MB. Ask Claude to split it before it's full." : null);
    } while (saveAgain);
  } catch (e) {
    tell((e as Error).message, true);
  } finally {
    saving = false;
  }
}

function tell(text: string | null, again = false) {
  notice.hidden = !text;
  notice.innerHTML = text ? `<p>${esc(text)}</p><button type="button" data-do="${again ? "save" : "understood"}">${again ? "Try again" : "Got it"}</button>` : "";
}

/** Starts again from what was saved last. */
function use(fresh: Funding) {
  data = fresh;
  undoList.length = 0;
  side = modal = scored = null;
  render();
}

async function start() {
  part("zones").innerHTML = zoneNames();
  // The shirts measure their names, so the font has to be there first.
  const font = Promise.race([document.fonts.load('500 14px "Inter Tight"'), new Promise((done) => setTimeout(done, 1500))]);
  try {
    store = await openStore();
    await store.enter(part("door"));
    await font;
    root.classList.remove("closed");
    const fresh = await store.load();
    const kept = localStorage.getItem(UNSAVED);
    const unsaved = kept ? (JSON.parse(kept) as Funding) : null;
    // A change that couldn't be saved last time. Only if nothing else has changed since.
    use(unsaved?.rev === fresh.rev ? unsaved : fresh);
    reopen(JSON.parse(sessionStorage.getItem(OPEN) ?? "{}"));
    sessionStorage.removeItem(OPEN);
    if (unsaved) {
      if (unsaved.rev === fresh.rev) await save();
      else localStorage.removeItem(UNSAVED);
    }
  } catch (e) {
    root.classList.remove("closed");
    part("top").innerHTML = `<h1>No data<span class="dot">.</span></h1><p class="broken">${esc(e instanceof Error ? e.message : e)}</p>`;
    root.classList.add("empty");
  }
}

// The page reloads by itself when the code of the website changes. What was being filled in at
// that moment comes back.
addEventListener("pagehide", () => sessionStorage.setItem(OPEN, JSON.stringify({ side, modal })));
function reopen(kept: { side?: typeof side; modal?: typeof modal }) {
  const exists = ({ card }: { card: Card }) => !("id" in card) || card.id === null || [...data.contacts, ...data.gifts, ...data.opening, ...(data.expenses ?? [])].some((x) => x.id === card.id);
  if (kept.side && exists(kept.side)) side = kept.side;
  if (kept.modal && exists(kept.modal)) modal = kept.modal;
  if (side || modal) render();
}

addEventListener("hashchange", (e) => {
  if (!data) return;
  const tab = (url: string) => tabOf(new URL(url).hash);
  if (tab(e.oldURL) === tab(e.newURL)) return; // only further down the same tab
  render(false);
  if (tabOf(location.hash) !== "funding" || location.hash === "#funding") scrollTo(0, 0);
  else document.querySelector(location.hash || "#funding")?.scrollIntoView();
});

/** Back in this window: the day can have changed, or something in another window. */
async function lookAgain() {
  if (document.hidden || !data || saving || localStorage.getItem(UNSAVED)) return;
  const fresh = await store.load().catch(() => null); // no connection: the next change says so
  if (fresh && fresh.rev > data.rev && !saving) {
    const open = { side, modal };
    use(fresh);
    reopen(open);
  }
  if (today() !== now) {
    if (view.month === monthOf(now)) view.month = monthOf(today());
    now = today();
    render();
  }
}
document.addEventListener("visibilitychange", lookAgain);
addEventListener("focus", lookAgain);
addEventListener("online", () => localStorage.getItem(UNSAVED) && save());

// ---------- Showing ----------

/** What a contact has brought in so far, or why it's still on the bench. */
function smallText(c: Contact, n: Numbers) {
  if (c.stage === 0) {
    if (isLocked(data, c)) return "after the registration";
    if (c.route === "parents") return "for its parents";
    if (c.route === "clubs") return "as a sponsor";
    if (c.id === "door") {
      if (n.beforeHalf) return n.bank >= n.half ? "not needed" : `on from ${formatDate(data.plan.half, { day: "numeric", month: "long" })}`;
      return n.onHalf >= n.half ? "not needed" : "can come on";
    }
  }
  if (c.stage !== 4) return "";
  if (c.captain) return c.brings || "the gear";
  const gifts = data.gifts.filter((g) => g.contact === c.id && !stopped(g, now));
  if (ROUTES[c.route].side === "supporters") return donors(gifts);
  const paid = gifts.filter((g) => g.from && g.from <= now);
  const list = paid.length ? paid : gifts;
  const once = sum(list.filter((g) => g.kind !== "monthly"), (g) => g.amount);
  const monthly = sum(list.filter((g) => g.kind === "monthly"), (g) => g.amount);
  const amount = [once && eur(once), monthly && `${eur(monthly)} a month`].filter(Boolean).join(" + ");
  return amount && !paid.length ? `${amount} promised` : amount;
}

function donors(gifts: Gift[]) {
  const paying = gifts.some((g) => g.from && g.from <= now);
  return paying ? `${gifts.length} ${gifts.length === 1 ? "donor" : "donors"}` : `${gifts.length} said yes`;
}

/** Every shirt that plays. People you know become part of "Own network" once they said yes. */
function shirts(n: Numbers): Shirt[] {
  const list = data.contacts
    .filter((c) => c.stage !== "out" && !(c.route === "network" && c.stage === 4))
    .map((c): Shirt => {
      const open = side?.card.kind === "contact" && side.card.id === c.id ? Number(side.answers.stage) : null;
      return {
        id: c.id, name: c.name, small: smallText(c, n), side: ROUTES[c.route].side,
        look: c.captain ? "captain" : isLocked(data, c) ? "locked" : "plain",
        stage: (open ?? c.stage) as Shirt["stage"],
        ball: n.us.some((b) => b.kind === "contact" && b.id === c.id),
      };
    });
  const network = data.gifts.filter((g) => g.route === "network" && (g.kind === "monthly" || g.asked) && !stopped(g, now));
  if (network.length) {
    list.push({ id: "network", name: "Own network", small: donors(network), side: "supporters", look: "plain", stage: 4, ball: false });
  }
  return list;
}

function render(walk = true) {
  const tab = tabOf(location.hash);
  part("tabs").innerHTML = sections.tabs(data, now, new Date().getHours(), undoList.at(-1)?.what ?? null, tab);
  part("play").hidden = tab !== "funding";
  part("money").hidden = tab !== "finances";
  part("crm").hidden = tab !== "sponsors";
  if (tab === "finances") renderMoney();
  else if (tab === "sponsors") renderCrm();
  else renderFunding(walk);
  renderDialog();
}

/** The Sponsors tab. */
function renderCrm() {
  const l = leads.lineup(data, now, crmView.skipped);
  const s = leads.stats(data, now);
  if (!l.todo.some((c) => c.id === crmView.current)) crmView.current = l.todo[0]?.id ?? null;
  const c = crmView.current ? contactOf(crmView.current)! : null;
  // Someone else in the middle: their answers start empty.
  if (!c) how = null;
  else if (how?.card.kind !== "outcome" || how.card.id !== c.id) how = { card: { kind: "outcome", id: c.id }, answers: crm.outcomeAnswers() };
  part("crm-top").innerHTML = crm.top(data, l, s, numbers(data, now).sponsors);
  part("lineup").innerHTML = crm.line(data, l, crmView.current, root.dataset.kit!);
  part("focus").hidden = !c;
  keepFocus(part("focus"), c ? crm.focus(data, c, how!.answers, l, now) : "");
  keepFocus(part("everyone"), crm.list(data, now, crmView, s));
}

/** The Finances tab. */
function renderMoney() {
  const list = entries(data, now);
  part("score").innerHTML = statement.score(list, now, view);
  keepFocus(part("chart"), statement.chart(list, now, view));
  part("sides").innerHTML = statement.sides(data, list, view);
  keepFocus(part("all"), statement.allTransactions(list, now, view));
}

function renderFunding(walk: boolean) {
  const n = numbers(data, now);
  part("top").innerHTML = sections.top(data, n, scored);
  part("bank").innerHTML = sections.bank(data, n, now, showAllEuros);
  part("twelfth-man").innerHTML = sections.twelfthMan(data, n, now);
  part("stats").innerHTML = sections.stats(n);
  part("last").innerHTML = sections.last(data, n, now, { kit: root.dataset.kit!, boots: root.dataset.boots! });
  renderPlay(n, walk);
}

/** Everyone who said no, the latest first. */
const saidNo = () => data.contacts.filter((c) => c.stage === "out").sort((a, b) => (b.since ?? "").localeCompare(a.since ?? ""));

/** The bench: two rows at most, so there's room left for the pitch. The ball sits in front. */
function drawBench(list: Shirt[], selected: string | null) {
  const bench = part("bench");
  const order = [...list].sort((a, b) => Number(b.ball) - Number(a.ball));
  const out = saidNo();
  const draw = (more: number) => {
    bench.innerHTML = `<span class="t">On the bench</span>${order.slice(0, order.length - more).map((s) => chip(s, s.id === selected)).join("")}${more ? moreChip(more, 0, null) : ""}${newChip(side?.card.kind === "new")}
      ${out.length ? `<p class="gone">Said no: ${out.slice(0, 3).map((c) => `<button type="button" data-open="${c.id}" data-kind="contact">${esc(c.name)}</button>`).join(", ")}${out.length > 3 ? ` and <button type="button" data-do="more" data-zone="out">${out.length - 3} more</button>` : ""}</p>` : ""}`;
    return Math.round(bench.clientHeight / bench.querySelector<HTMLElement>(".chip.new")!.offsetHeight);
  };
  // As many as fit in two rows: halve until it fits, with hundreds on the bench too.
  if (draw(0) <= 2) return;
  let fits = order.length, over = 0;
  while (fits - over > 1) {
    const mid = Math.floor((fits + over) / 2);
    if (draw(mid) > 2) over = mid;
    else fits = mid;
  }
  draw(fits);
}

/** The pitch, the bench and what is beside them. Shirts walk to their new spot. */
function renderPlay(n = numbers(data, now), walk = true) {
  const field = part("pitch");
  const places = () => new Map([...root.querySelectorAll<HTMLElement>("[data-shirt]")].map((e) => [e.dataset.shirt!, e.getBoundingClientRect()]));
  const before = places();

  const all = shirts(n);
  const selected = side?.card.kind === "contact" ? side.card.id : side?.card.kind === "network" ? "network" : null;
  drawBench(all.filter((s) => s.stage === 0), selected);
  // The pitch gets what the headline and the bench leave of the first screen.
  const above = field.getBoundingClientRect().top - part("tabs").getBoundingClientRect().top;
  const height = Math.round(Math.min(700, Math.max(360, innerHeight - above - part("bench").offsetHeight - 40)));
  field.style.height = `${height}px`;
  const drawn = pitch(all.filter((s) => s.stage > 0), selected, field.clientWidth, height);
  field.innerHTML = drawn.html;
  field.dataset.size = drawn.size;

  if (walk && before.size && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    for (const [id, to] of places()) {
      const from = before.get(id);
      const [x, y] = from ? [from.left - to.left, from.top - to.top] : [0, 0];
      if (Math.hypot(x, y) < 2) continue;
      root.querySelector(`[data-shirt="${id}"]`)!.animate([{ translate: `${x}px ${y}px` }, { translate: "0 0" }], { duration: 260, easing: "ease-out" });
    }
  }
  renderSide(n);
}

function renderSide(n = numbers(data, now)) {
  const html = () => {
    const card = side?.card;
    if (card?.kind === "contact") return cards.contactCard(data, contactOf(card.id)!, side!.answers, now);
    if (card?.kind === "network") return cards.networkCard(data, now);
    if (card?.kind === "new") return cards.newCard(side!.answers, now);
    if (card?.kind === "more") {
      if (card.zone === "out") {
        return cards.moreCard("Not this time", "Said no", saidNo().map((c) => ({ id: c.id, name: c.name, text: c.since ? formatDate(c.since, { day: "numeric", month: "long" }) : "" })));
      }
      const here = shirts(n).filter((s) => String(s.stage) === card.zone && s.look !== "captain" && (!card.side || s.side === card.side));
      return cards.moreCard(STAGES[Number(card.zone)], "Everyone here", here.map((s) => ({ id: s.id, name: s.name, text: s.small || contactOf(s.id)?.next || "" })));
    }
    return sections.lists(n, now, showAll);
  };
  keepFocus(part("side"), html());
}

function renderDialog() {
  if (!modal) return dialog.open ? dialog.close() : undefined;
  const { card, answers } = modal;
  // Removed in another window in the meantime.
  if ((card.kind === "sponsor" && card.id || card.kind === "outcome" || card.kind === "email") && !contactOf((card as { id: string }).id)) {
    modal = null;
    return dialog.open ? dialog.close() : undefined;
  }
  const lead = "id" in card && card.id ? contactOf(card.id) : undefined;
  const html =
    card.kind === "sponsor" ? crm.sponsorCard(data, lead ?? null, answers, now)
    : card.kind === "outcome" ? crm.outcomeCard(lead!, answers, now)
    : card.kind === "email" ? crm.emailCard(data, lead!, answers)
    : card.kind === "paste" ? crm.pasteCard(data, answers)
    : card.kind === "sheet" ? crm.sheetCard(data, answers)
    : card.kind === "templates" ? crm.templatesCard(data)
    : card.kind === "template" ? crm.templateCard(answers, card.id === null)
    : card.kind === "club" ? crm.clubCard(data, card.name, answers, now)
    : card.kind === "gift" ? cards.giftCard(data, giftOf(card.id)!, answers, now)
    : card.kind === "money" ? cards.moneyCard(data, card, answers, now)
    : card.kind === "expense" ? cards.expenseCard(card.id === null, answers, now)
    : card.kind === "bank" ? cards.bankCard(numbers(data, now), answers)
    : card.kind === "step" ? cards.stepCard(data, data.opening.find((s) => s.id === card.id)!, answers, now)
    : "";
  keepFocus(dialog, html);
  if (!dialog.open) dialog.showModal();
}

/** Replaces the content, and puts the cursor back where it was. */
function keepFocus(box: HTMLElement, html: string) {
  const old = document.activeElement as HTMLInputElement | null;
  const inside = old && box.contains(old) && old.name;
  const at = inside && "selectionStart" in old ? [old.selectionStart, old.selectionEnd] : null;
  box.innerHTML = html;
  if (!inside) return;
  const same = [...box.querySelectorAll<HTMLInputElement>(`[name="${old.name}"]`)];
  const next = same.find((e) => e.value === old.value) ?? same[0];
  next?.focus({ preventScroll: true });
  if (at && at[0] != null) next?.setSelectionRange?.(at[0], at[1]);
}

// ---------- Opening and closing cards ----------

/**
 * On to something else while a shirt's card is open: what was changed there is saved, as if you
 * clicked "Play on". False if something is still missing: then that card stays open and says what.
 */
function finish() {
  if (side?.card.kind !== "contact") return true;
  const { card, answers } = side;
  const c = contactOf(card.id);
  if (!c || Object.entries(cards.contactAnswers(data, c, null, now)).every(([key, value]) => answers[key] === value)) return true;
  renderPlay(); // a shirt that was being dragged goes back first
  return playOn(part("side").querySelector("form")!, card.id, answers) !== false;
}

function openSide(card: Card, answers: Answers = {}) {
  if (!finish()) return;
  scored = null;
  side = { card, answers };
  render();
}

function openContact(id: string, stage: number | null = null) {
  const c = contactOf(id);
  if (!c) return;
  if (side?.card.kind === "contact" && side.card.id === id) {
    // Already open: keep what's filled in, and only follow the shirt if it was dragged.
    if (stage != null) side.answers = { ...cards.contactAnswers(data, c, stage, now), name: side.answers.name, notes: side.answers.notes };
    return renderPlay();
  }
  openSide({ kind: "contact", id }, cards.contactAnswers(data, c, stage, now));
  if (side?.card.kind !== "contact" || side.card.id !== id) return; // the open card isn't ready yet
  // Just moved: straight to the first thing that has to be filled in.
  if (stage != null) part("side").querySelector<HTMLElement>('[name="asked"], [name="amount"], [name="brings"], [name="next"]')?.focus({ preventScroll: true });
}

function openDialog(card: Card, answers: Answers) {
  scored = null;
  modal = { card, answers };
  renderDialog();
}

function openGift(id: string) {
  const g = giftOf(id);
  if (g) openDialog({ kind: "gift", id }, cards.giftAnswers(g, now));
}

function openMoney(route: Route | null, monthly: boolean) {
  const card = { kind: "money" as const, route, monthly };
  openDialog(card, cards.moneyAnswers(card, now, data));
}

function openExpense(id: string | null) {
  const e = (data.expenses ?? []).find((x) => x.id === id) ?? null;
  openDialog({ kind: "expense", id: e && e.id }, cards.expenseAnswers(e, now));
}

function openStep(id: string) {
  const s = data.opening.find((x) => x.id === id);
  if (s) openDialog({ kind: "step", id }, cards.stepAnswers(s));
}

dialog.addEventListener("close", () => (modal = null));

// ---------- Filling in a card ----------

/** The open card a form belongs to. */
const cardOf = (form: Element) => (dialog.contains(form) ? modal! : part("crm").contains(form) ? how! : side!);

function readForm(form: HTMLFormElement, open: { answers: Answers }) {
  open.answers = { ...open.answers, ...(Object.fromEntries(new FormData(form)) as Answers) };
  form.querySelectorAll<HTMLInputElement>("input[type=checkbox]").forEach((e) => (open.answers[e.name] = e.checked ? "on" : ""));
}

const refresh = (form: Element) => (dialog.contains(form) ? renderDialog() : part("crm").contains(form) ? renderCrm() : renderPlay());

root.addEventListener("input", (e) => {
  const input = e.target as HTMLInputElement;
  if (input.dataset.filter) {
    view.filter[input.dataset.filter as "category" | "search"] = input.value;
    return void (part("found").innerHTML = statement.found(entries(data, now), now, view));
  }
  if (input.dataset.crm) {
    if (input.dataset.crm === "club") crmView.club = input.value;
    else crmView.search = input.value;
    return void (part("crm-found").innerHTML = crm.found(data, now, crmView));
  }
  const form = input.closest("form");
  if (!form) return;
  if (input.dataset.file != null) return void readFile(form, input);
  const open = cardOf(form);
  const before = open.answers;
  readForm(form, open);
  const a = open.answers;

  if (open.card.kind === "contact") {
    const c = contactOf(open.card.id)!;
    if (input.name === "stage") {
      // Another zone asks other things.
      open.answers = { ...cards.contactAnswers(data, c, Number(a.stage), now), name: a.name, notes: a.notes };
    } else if (input.name === "turn") {
      // The other side has the ball, so there's another step and another day.
      const own = (c.turn ?? "none") === a.turn && String(c.stage) === a.stage;
      if (before.next === c.next || own) a.next = own ? c.next : "";
      a.due = own ? (c.due ?? "") : a.turn === "them" ? addDays(now, 7) : "";
    }
  } else if (open.card.kind === "outcome") {
    if (input.name === "kind" && !leads.outcomesFor(a.kind as leads.Kind).includes(a.outcome as Outcome)) a.outcome = "";
    if (input.name === "outcome") Object.assign(a, leads.outcomeDefaults(a.outcome as Outcome, now));
  } else if (open.card.kind === "email" && (input.name === "template" || input.name === "to")) {
    // Another email, or someone else: filled in again.
    const c = contactOf(open.card.id)!;
    const t = data.templates?.find((x) => x.id === a.template);
    const person = c.people?.find((p) => p.email === a.to);
    if (input.name === "template" || t) Object.assign(a, { subject: t ? leads.fill(t.subject, c, person) : "", body: t ? leads.fill(t.body, c, person) : "" });
  } else if (open.card.kind === "expense" && input.name === "category") {
    // The same as last time is usually right: the coach, the bank.
    const last = (data.expenses ?? []).filter((x) => x.category === a.category).sort((x, y) => y.date.localeCompare(x.date))[0];
    if (open.card.id === null && last && !a.name.trim() && !a.amount.trim()) Object.assign(a, { name: last.name, amount: String(last.amount).replace(".", ",") });
  } else if (open.card.kind === "step" && input.name === "turn") {
    a.due = a.turn === "them" ? addDays(now, 7) : "";
  } else if (open.card.kind === "money" && input.name === "kind") {
    if (a.kind === "monthly" && !a.amount) a.amount = String(data.plan.gift);
  }

  // Typing (dates too) only updates the hints. The card itself is drawn again when a choice
  // changes, or when a field appears or disappears.
  const typed = input.matches('textarea, input:not([type="radio"], [type="checkbox"])');
  const appeared = ["joined", "amount", "next"].includes(input.name) && !before[input.name]?.trim() !== !a[input.name]?.trim();
  if (!typed || appeared) return refresh(form);
  const preview = form.querySelector("[data-preview]");
  if (preview) {
    const p = crm.pastePreview(data, a.rows);
    preview.innerHTML = p.html;
    form.querySelector("[data-count]")!.textContent = p.button;
  }
  const hint = form.querySelector("[data-joined]");
  if (hint) hint.textContent = cards.joinedHint(a.joined, data.plan.gift);
  form.querySelectorAll<HTMLElement>("[data-pick]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.date === a[b.dataset.pick!])));
  if (form.querySelector("[data-gap]")) renderDialog();
});

/** A list as a file: its rows go into the box, and its name is where the list came from. */
function readFile(form: HTMLFormElement, input: HTMLInputElement) {
  const file = input.files?.[0];
  if (!file || modal?.card.kind !== "paste") return;
  readForm(form, modal);
  file.text().then((text) => {
    if (modal?.card.kind !== "paste") return;
    modal.answers.rows = text.replace(/^\uFEFF/, "");
    if (!modal.answers.source?.trim()) modal.answers.source = file.name.replace(/\.[^.]+$/, "");
    renderDialog();
  });
}

/** Shows what's missing on the card itself. */
function wrong(form: Element, text: string, name: string) {
  const p = form.querySelector<HTMLElement>(".wrong")!;
  p.textContent = text;
  p.hidden = false;
  form.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
  return false;
}
const AMOUNT = "Fill in an amount, for example 10 or 12,50.";

/** The day money came in, or null if it's only promised. */
const paidOn = (a: Answers) => (a.paid === "yes" ? a.from || now : null);

root.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  const open = cardOf(form);
  readForm(form, open);
  const { card, answers: a } = open;
  if (card.kind === "contact") playOn(form, card.id, a);
  if (card.kind === "new") sign(form, a);
  if (card.kind === "gift") saveGift(form, card.id, a);
  if (card.kind === "money") addMoney(form, card, a);
  if (card.kind === "bank") correct(form, a);
  if (card.kind === "expense") saveExpense(form, card.id, a);
  if (card.kind === "outcome") saveOutcome(form, card.id, a);
  if (card.kind === "sponsor") saveSponsor(form, card.id, a);
  if (card.kind === "email") sentEmail(card.id, a);
  if (card.kind === "paste") pasteList(form, a);
  if (card.kind === "sheet") fromSheet(form, a);
  if (card.kind === "template") saveTemplate(form, card.id, a);
  if (card.kind === "club") saveClub(form, card.name, a);
  if (card.kind === "step") {
    modal = null;
    change("the step", (f) => {
      const s = f.opening.find((x) => x.id === card.id)!;
      Object.assign(s, { turn: a.turn, next: a.next.trim() || s.next, due: a.due || null, since: s.turn === a.turn ? s.since : now });
    });
  }
});

/** Keeps the step that's over in the build-up. */
function remember(c: Contact) {
  if (c.next || c.stage !== 0) (c.history ??= []).push({ date: now, stage: c.stage, turn: c.turn, next: c.next });
}

function playOn(form: Element, id: string, a: Answers) {
  const c = contactOf(id)!;
  const stage = Number(a.stage) as Contact["stage"];
  const name = a.name.trim();
  if (!name) return wrong(form, "Fill in a name.", "name");
  if (isLocked(data, c) && c.stage !== "out") {
    side = null;
    return change(name, (f) => void Object.assign(f.contacts.find((x) => x.id === id)!, { name, notes: a.notes.trim() }));
  }

  // What the goal brought in.
  const gifts: Gift[] = [];
  const gift = (g: Partial<Gift>): Gift => ({
    id: newId(), name, route: c.route, contact: id, kind: "once", amount: 0, yes: now, from: paidOn(a), until: null, ...g,
  });
  const crowd = c.route === "parents" || c.route === "door";
  const count = (text: string) => (/^\s*\d*\s*$/.test(text) ? Number(text) : null);
  const asked = count(a.asked);
  const no = count(a.no);
  if (stage === 4 && !c.captain) {
    const before = data.gifts.some((g) => g.contact === id);
    if (crowd) {
      if (asked == null) return wrong(form, "How many did you ask? Only a number.", "asked");
      if (no == null) return wrong(form, "How many said no? Only a number.", "no");
      parseJoined(a.joined, data.plan.gift).forEach((p) => gifts.push(gift({ ...p, kind: "monthly" })));
    } else if (a.amount.trim() || !before) {
      const amount = parseAmount(a.amount);
      if (!amount) return wrong(form, AMOUNT, "amount");
      gifts.push(gift({ amount, kind: a.kind as Gift["kind"], asked: true }));
    }
  }

  const turn = a.turn === "none" ? null : (a.turn as Contact["turn"]);
  const next = turn ? a.next.trim() : "";
  const goal = gifts.length || (stage === 4 && c.stage !== 4);
  side = null;
  change(name, (f) => {
    const x = f.contacts.find((y) => y.id === id)!;
    if (x.stage !== stage || x.turn !== turn || x.next !== next) {
      remember(x);
      x.since = now;
    }
    Object.assign(x, { name, stage, turn, next, due: turn ? a.due || null : null, notes: a.notes.trim() });
    if (stage === 4 && crowd) Object.assign(x, { asked: asked || 0, no: no || 0 });
    if (stage === 4 && x.captain) {
      x.brings = a.brings.trim();
      x.steps?.forEach((s) => (s.done ??= now));
    }
    f.gifts.push(...gifts);
  }, goal ? name : null);
}

function sign(form: Element, a: Answers) {
  const name = a.name.trim();
  if (!name) return wrong(form, "Fill in a name.", "name");
  const routes: Route[] = a.who === "person" ? ["network"] : a.who === "business" ? ["business"] : [a.parents && "parents", a.sponsor && "clubs"].filter(Boolean) as Route[];
  if (!routes.length) return wrong(form, "Choose at least one: their parents, or a sponsor deal.", "parents");
  const next = a.next.trim();
  side = null;
  change(`new signing ${name}`, (f) => {
    routes.forEach((route, i) => {
      // One first step, so one ball: the second shirt of a club waits for the first.
      const turn = next && i === 0 ? "us" : null;
      f.contacts.push({ id: newId(), name, route, stage: 0, turn, next: turn ? next : "", due: turn ? a.due || null : null, since: now, notes: "", history: [] });
    });
  });
}

function saveGift(form: Element, id: string, a: Answers) {
  const amount = parseAmount(a.amount);
  if (!amount) return wrong(form, AMOUNT, "amount");
  modal = null;
  change(a.name.trim() || "a gift", (f) => {
    const g = f.gifts.find((x) => x.id === id)!;
    g.name = a.name.trim();
    g.from = paidOn(a);
    changeAmount(g, amount, now);
  });
}

function addMoney(form: Element, card: Extract<Card, { kind: "money" }>, a: Answers) {
  const name = a.name.trim();
  const amount = parseAmount(a.amount);
  const monthly = card.monthly || a.kind === "monthly";
  if (!name && !monthly) return wrong(form, "Fill in who it's from.", "name");
  if (!amount) return wrong(form, AMOUNT, "amount");
  const route = a.route as Route;
  // Already on the pitch under that name? Then it belongs to that shirt.
  const same = data.contacts.find((c) => c.route === route && c.name.toLowerCase() === name.toLowerCase());
  const contact = route === "parents" ? a.contact || null : (same?.id ?? null);
  const day = paidOn(a);
  if (day && day <= now) view.month = monthOf(day);
  modal = null;
  change(name || "a donor", (f) => {
    f.gifts.push({ id: newId(), name, route, contact, kind: monthly ? "monthly" : (a.kind as Gift["kind"]), amount, yes: now, from: paidOn(a), until: null });
  }, card.monthly ? name || "Someone said yes" : null);
}

function saveExpense(form: Element, id: string | null, a: Answers) {
  const amount = parseAmount(a.amount);
  if (!a.category) return wrong(form, "Choose what it was for.", "category");
  if (!amount) return wrong(form, AMOUNT, "amount");
  if (!a.date || a.date > now) return wrong(form, a.date ? "That day is still to come. Add it once it's paid." : "Fill in the day.", "date");
  const expense = { id: id ?? newId(), date: a.date, name: a.name.trim(), category: a.category, amount };
  modal = null;
  view.month = monthOf(a.date);
  view.open[view.month] = true;
  change(expense.name || expense.category, (f) => void (f.expenses = [...(f.expenses ?? []).filter((x) => x.id !== expense.id), expense]));
}

function correct(form: Element, a: Answers) {
  const real = /^\s*0\s*$/.test(a.amount) ? 0 : parseAmount(a.amount);
  if (real == null) return wrong(form, AMOUNT, "amount");
  const amount = Math.round((real - numbers(data, now).bank) * 100) / 100;
  modal = null;
  if (!amount) return renderDialog();
  change("the bank amount", (f) => void f.corrections.push({ id: newId(), date: now, amount }));
}

// ---------- The Sponsors tab ----------

const openLead = (id: string) => contactOf(id) && openDialog({ kind: "sponsor", id }, crm.sponsorAnswers(contactOf(id)!));
const openEmail = (id: string) => contactOf(id) && openDialog({ kind: "email", id }, crm.emailAnswers(data, contactOf(id)!));

/** After a call or an email. A yes goes on to the pitch, to fill in what they give. */
function saveOutcome(form: Element, id: string, a: Answers) {
  if (!a.outcome) return wrong(form, "Choose what happened.", "outcome");
  const c = contactOf(id)!;
  const outcome = a.outcome as Outcome;
  const inLineup = !dialog.contains(form);
  if (inLineup) {
    // On to the next one, also when this one is still due today.
    crmView.skipped = [...crmView.skipped.filter((x) => x !== id), id];
    crmView.current = null;
    how = null;
  } else modal = null;
  change(`${c.name}, ${leads.OUTCOMES[outcome].label.replace("…", "").toLowerCase()}`, (f) => {
    const x = f.contacts.find((y) => y.id === id)!;
    // The name they gave on the phone goes on the card.
    const heard = outcome !== "none" ? crm.heardOf(a) : null;
    if (heard) x.people = [heard, ...(x.people ?? []).filter((p) => p.name.trim() || p.phone !== heard.phone)];
    leads.logTouch(x, { kind: a.kind as leads.Kind, outcome, note: a.note, next: a.next, due: a.due }, now);
  });
  if (outcome === "yes") {
    location.hash = "#funding";
    openContact(id, 4);
    scrollTo(0, 0);
  }
}

/** The details of a club or business. Without `close` the card stays open. */
function saveSponsor(form: Element, id: string | null, a: Answers, close = true) {
  const name = a.name.trim();
  if (!name) return wrong(form, "Fill in a name.", "name");
  const same = leads.sponsorsOf(data).find((c) => c.id !== id && c.name.trim().toLowerCase() === name.toLowerCase());
  if (same) return wrong(form, `${same.name} is already on the list.`, "name");
  const route = a.route as Route;
  const clubs = route === "business" ? [...new Set(a.clubs.split(",").map((k) => k.trim()).filter(Boolean))] : [];
  const priority = Number(a.priority) as leads.Priority;
  const details: Partial<Contact> = {
    name, route, place: a.place.trim(), website: a.website.trim(), clubs, level: route === "business" ? a.level.trim() : "",
    priority: [1, 2, 3].includes(priority) ? priority : undefined, notes: a.notes.trim(), people: crm.peopleOf(a),
  };
  if (close) modal = null;
  change(name, (f) => {
    let c = id ? f.contacts.find((x) => x.id === id) : undefined;
    if (!c) {
      c = { id: newId(), name, route, stage: 0, turn: null, next: "", due: null, since: now, notes: "", history: [] };
      f.contacts.push(c);
    }
    Object.assign(c, details);
    // `club` was one club, from before `clubs`.
    delete c.club;
    for (const k of ["place", "website", "level", "priority"] as const) if (!c[k]) delete c[k];
    if (!c.clubs?.length) delete c.clubs;
    if (!c.people?.length) delete c.people;
  });
  if (!close && modal) modal.answers = crm.sponsorAnswers(contactOf(id!)!);
}

/** Something else from a sponsor's card: what was changed on it is saved first. */
function keepSponsor(): string | null {
  if (modal?.card.kind !== "sponsor" || !modal.card.id) return null;
  const { id } = modal.card;
  const fresh = crm.sponsorAnswers(contactOf(id)!);
  const a = modal.answers;
  const changed = Object.keys({ ...fresh, ...a }).some((k) => k !== "people" && (fresh[k] ?? "") !== (a[k] ?? ""));
  if (changed && saveSponsor(dialog.querySelector("form")!, id, a, false) === false) return null;
  return id;
}

function sentEmail(id: string, a: Answers) {
  const c = contactOf(id)!;
  const to = a.to.trim();
  modal = null;
  change(`${c.name}, email sent`, (f) => {
    const x = f.contacts.find((y) => y.id === id)!;
    // A new address goes on their card.
    if (to && !x.people?.some((p) => p.email === to)) {
      if (x.people?.length && !x.people[0].email) x.people[0].email = to;
      else (x.people ??= []).push({ name: "", email: to });
    }
    leads.logTouch(x, { kind: "email", outcome: "sent", note: a.subject.trim() && `Sent: ${a.subject.trim()}`, next: "", due: addDays(now, 7), template: a.template || undefined }, now);
  });
}

function pasteList(form: Element, a: Answers) {
  const { rows, clubs, updates } = leads.parseList(a.rows, leads.sponsorsOf(data));
  if (clubs.length) {
    modal = null;
    return change(`${clubs.length} clubs from a list`, (f) => void (f.clubs = leads.mergeClubs(f.clubs ?? [], clubs, newId).list));
  }
  if (!rows.length && !updates.length) return wrong(form, "There's nothing new to add.", "rows");
  modal = null;
  crmView.open.bench = true;
  const source = a.source ?? "";
  change([rows.length && `${rows.length} from a list`, updates.length && `${updates.length} updated`].filter(Boolean).join(", "), (f) => {
    f.contacts.push(...rows.map((r) => leads.fromRow(r, newId(), now, source)));
    for (const u of updates) {
      const c = f.contacts.find((x) => x.id === u.id);
      if (c) leads.applyUpdate(c, u.fields);
    }
  });
}

// ---------- The linked Google Sheet ----------

/** Opens the sheet's card, and reads it straight away if Google doesn't have to be asked first. */
function openSheet() {
  openDialog({ kind: "sheet" }, { link: "", state: "", message: "", companies: "", clubs: "", relink: "" });
  if (data.sheet && store.sheetReady()) readSheet();
}

/** Reads every tab: the one with companies and the one with clubs (Club and Town, no company). */
async function readSheet() {
  const id = data.sheet?.id;
  if (!id || modal?.card.kind !== "sheet") return;
  Object.assign(modal.answers, { state: "reading", message: "" });
  renderDialog();
  const found: Record<string, string> = { state: "read", message: "", companies: "", clubs: "" };
  try {
    const tabs = await store.sheet(id);
    // The first tab of each kind. A tab without those column names (the explanation) is left alone.
    for (const values of Object.values(tabs)) {
      const kind = leads.tabKind(values);
      if (kind && !found[kind]) found[kind] = leads.fromSheet(values);
    }
    if (!found.companies && !found.clubs) Object.assign(found, { state: "wrong", message: "The sheet has no tab with column names like Company, or Club and Town, in its first row." });
  } catch (e) {
    Object.assign(found, { state: "wrong", message: e instanceof Error ? e.message : String(e) });
  }
  if (modal?.card.kind !== "sheet" || data.sheet?.id !== id) return;
  Object.assign(modal.answers, found);
  renderDialog();
}

function fromSheet(form: Element, a: Answers) {
  if (!data.sheet || a.relink === "on") {
    const id = leads.sheetIdOf(a.link ?? "");
    if (!id) return wrong(form, "That isn't a link to a Google Sheet. Open the sheet and copy the address at the top.", "link");
    modal = { card: { kind: "sheet" }, answers: { link: "", state: "", message: "", companies: "", clubs: "", relink: "" } };
    change("The sheet is linked", (f) => void (f.sheet = { id }));
    return readSheet();
  }
  const { rows, updates } = leads.parseList(a.companies ?? "", leads.sponsorsOf(data));
  const { clubs } = leads.parseList(a.clubs ?? "", []);
  if (!rows.length && !updates.length && !clubs.length) return wrong(form, "There's nothing new on the sheet.", "link");
  modal = null;
  if (rows.length) crmView.open.bench = true;
  const what = [rows.length && `${rows.length} from the sheet`, updates.length && `${updates.length} filled in`, clubs.length && "clubs"].filter(Boolean).join(", ");
  change(what, (f) => {
    f.contacts.push(...rows.map((r) => leads.fromRow(r, newId(), now, "the sponsor sheet")));
    for (const u of updates) {
      const c = f.contacts.find((x) => x.id === u.id);
      if (c) leads.applyUpdate(c, u.fields);
    }
    if (clubs.length) f.clubs = leads.mergeClubs(f.clubs ?? [], clubs, newId, true).list;
  });
}

const openClub = (name: string) => openDialog({ kind: "club", name }, crm.clubAnswers(leads.clubOf(data, name), name));

/** A club's details. A new name is changed on its sponsors too, so they stay together. */
function saveClub(form: Element, old: string, a: Answers) {
  const name = a.name.trim();
  if (!name) return wrong(form, "Fill in a name.", "name");
  const same = leads.clubOf(data, name);
  const was = leads.clubOf(data, old);
  if (same && same !== was) return wrong(form, `${same.name} is already a club.`, "name");
  const club: Omit<Club, "id"> = { name, town: a.town.trim() };
  const teams = Number.parseInt(a.teams, 10);
  if (teams > 0) club.teams = teams;
  for (const k of ["email", "phone", "contact", "website", "size", "priority", "notes"] as const) if (a[k]?.trim()) club[k] = a[k].trim();
  modal = { card: { kind: "club", name }, answers: crm.clubAnswers({ id: "", ...club }, name) };
  change(name, (f) => {
    const list = f.clubs ?? [];
    const i = list.findIndex((k) => k.name.toLowerCase() === old.toLowerCase());
    f.clubs = i >= 0 ? list.map((k, j) => (j === i ? { id: k.id, ...club } : k)) : [...list, { id: newId(), ...club }];
    if (name !== old) {
      for (const c of f.contacts) {
        const had = leads.clubsOf(c);
        if (had.some((k) => k.toLowerCase() === old.toLowerCase())) {
          c.clubs = had.map((k) => (k.toLowerCase() === old.toLowerCase() ? name : k));
          delete c.club;
        }
      }
    }
  });
}

function saveTemplate(form: Element, id: string | null, a: Answers) {
  if (!a.name.trim()) return wrong(form, "Give it a name. Only you see it.", "name");
  if (!a.body.trim()) return wrong(form, "Write the email.", "body");
  const t: Template = { id: id ?? newId(), name: a.name.trim(), subject: a.subject.trim(), body: a.body.trim() };
  modal = { card: { kind: "templates" }, answers: {} };
  change(t.name, (f) => {
    const list = f.templates ?? [];
    f.templates = list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [...list, t];
  });
}

function lineUpOne(id: string) {
  const c = contactOf(id);
  if (c) change(`${c.name}, in today's line-up`, (f) => leads.lineUp(f.contacts.find((x) => x.id === id)!, now));
}

// ---------- Steps ----------

/** Ticks a step, or takes the tick back. The next one starts waiting from today. */
function tick(steps: Step[], id: string) {
  const s = steps.find((x) => x.id === id)!;
  s.done = s.done ? null : now;
  const next = currentStep(steps);
  if (next) next.since = now;
  return next;
}

function tickGear(id: string) {
  const boss = data.contacts.find((c) => c.captain && c.stage !== "out")!;
  const name = boss.steps!.find((s) => s.id === id)!.name;
  const last = boss.steps!.filter((s) => !s.done).length === 1 && !boss.steps!.find((s) => s.id === id)!.done;
  change(name, (f) => {
    const c = f.contacts.find((x) => x.id === boss.id)!;
    const next = tick(c.steps!, id);
    remember(c);
    // The captain's shirt follows the steps: the next one says whose ball it is.
    Object.assign(c, { since: now, turn: next?.turn ?? null, next: next?.next ?? "", due: next?.turn === "them" ? addDays(now, 7) : null });
    if (!next) c.stage = 4;
    else if (c.stage === 4) c.stage = 3;
  }, last ? boss.name : null);
}

const GEAR: Step[] = [
  { id: "proposal", name: "Proposal sent", turn: "us", next: "Send the proposal", done: null },
  { id: "quotes", name: "Quotes for the gear", turn: "us", next: "Get the quotes", done: null },
  { id: "agreed", name: "Amount agreed", turn: "them", next: "Decides about the amount", done: null },
];

// ---------- Clicks ----------

const actions: Record<string, (el: HTMLElement) => void> = {
  undo,
  save,
  understood: () => tell(null),
  leave: () => void store.leave?.(),
  new: () => {
    openSide({ kind: "new" }, cards.newAnswers());
    part("side").querySelector<HTMLElement>('[name="name"]')?.focus({ preventScroll: true });
  },
  more: (el) => openSide({ kind: "more", zone: el.dataset.zone!, side: el.dataset.side ?? "" }),
  all: () => { showAll = true; renderSide(); },
  "all-euros": () => { showAllEuros = !showAllEuros; render(); },
  money: () => openMoney(null, false),
  donor: () => openMoney(side?.card.kind === "network" ? "network" : null, true),
  expense: () => openExpense(null),
  "remove-expense": () => {
    if (modal?.card.kind !== "expense") return;
    const { id } = modal.card;
    modal = null;
    change("the payment, removed", (f) => void (f.expenses = f.expenses!.filter((x) => x.id !== id)));
  },
  download: () => {
    const url = URL.createObjectURL(new Blob([spreadsheet(entries(data, now))], { type: "text/csv;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: `samba-street-finances-${now}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  correct: () => openDialog({ kind: "bank" }, { amount: "" }),
  close: (el) => {
    if (dialog.contains(el)) return dialog.close();
    side = null;
    render();
  },
  no: () => withContact("said no", (c) => {
    remember(c);
    Object.assign(c, { stage: "out", turn: null, next: "", due: null, since: now });
  }),
  remove: () => withContact("removed", (c, f) => {
    f.contacts = f.contacts.filter((x) => x !== c);
    f.gifts.forEach((g) => g.contact === c.id && (g.contact = null));
  }),
  armband: () => withContact("the armband", (c, f) => {
    // There's only one: whoever had it before doesn't get it back by itself.
    f.contacts.filter((x) => x.captain).forEach((x) => (x.captain = false));
    c.captain = true;
    c.steps ??= structuredClone(GEAR);
  }),
  stop: () => withGift("stopped", (g) => stopGift(g, now)),
  resume: () => withGift("is back", (g) => resumeGift(g, now)),
  "remove-gift": () => withGift("removed", (g, f) => {
    f.gifts = f.gifts.filter((x) => x !== g);
    // Someone you know who didn't say yes after all goes back onto the pitch.
    const c = f.contacts.find((x) => x.id === g.contact);
    if (c?.route === "network" && !f.gifts.some((x) => x.contact === c.id)) Object.assign(c, { stage: 3, turn: "us", next: "", since: now });
  }),
  // The Sponsors tab
  "new-sponsor": () => openDialog({ kind: "sponsor", id: null }, crm.sponsorAnswers(null)),
  paste: () => openDialog({ kind: "paste" }, { rows: "", source: "" }),
  sheet: openSheet,
  // Gone from the Sponsors tab and the pitch. Undo brings them back.
  "remove-sponsor": () => {
    if (modal?.card.kind !== "sponsor" || !modal.card.id) return;
    const id = modal.card.id;
    const name = contactOf(id)?.name ?? "A sponsor";
    modal = null;
    if (crmView.current === id) crmView.current = null;
    change(`${name}, removed`, (f) => {
      f.contacts = f.contacts.filter((x) => x.id !== id);
      f.gifts.forEach((g) => g.contact === id && (g.contact = null));
    });
  },
  "sheet-read": () => readSheet(),
  "sheet-relink": () => modal?.card.kind === "sheet" && (Object.assign(modal.answers, { relink: "on", state: "" }), renderDialog()),
  "sheet-keep": () => modal?.card.kind === "sheet" && (Object.assign(modal.answers, { relink: "" }), renderDialog()),
  "club-filter": () => {
    if (modal?.card.kind !== "club") return;
    Object.assign(crmView, { club: modal.card.name, filter: "", search: "" });
    modal = null;
    dialog.close();
    renderCrm();
    part("everyone").scrollIntoView({ behavior: "smooth" });
  },
  templates: () => openDialog({ kind: "templates" }, {}),
  "remove-template": () => {
    if (modal?.card.kind !== "template" || !modal.card.id) return;
    const { id } = modal.card;
    modal = { card: { kind: "templates" }, answers: {} };
    change("the template, removed", (f) => void (f.templates = (f.templates ?? []).filter((t) => t.id !== id)));
  },
  "person-add": () => {
    if (modal?.card.kind !== "sponsor") return;
    readForm(dialog.querySelector("form")!, modal);
    const n = (Number(modal.answers.people) || 1) + 1;
    modal.answers.people = String(n);
    renderDialog();
    dialog.querySelector<HTMLElement>(`[name="p${n - 1}name"]`)?.focus();
  },
  skip: () => {
    const id = crmView.current;
    if (!id) return;
    crmView.skipped = [...crmView.skipped.filter((x) => x !== id), id];
    crmView.current = null;
    renderCrm();
  },
  email: (el) => openEmail(el.dataset.id!),
  mail: () => {
    if (modal?.card.kind !== "email") return;
    const form = dialog.querySelector("form")!;
    readForm(form, modal);
    const { to, subject, body } = modal.answers;
    if (!to.trim()) return void wrong(form, "Fill in their email address.", "to");
    Object.assign(document.createElement("a"), { href: leads.mailto(to.trim(), subject, body) }).click();
  },
  "email-card": () => {
    const id = keepSponsor();
    if (id) openEmail(id);
  },
  log: () => {
    const id = keepSponsor();
    if (id) openDialog({ kind: "outcome", id }, crm.outcomeAnswers());
  },
  "line-up": () => {
    const id = keepSponsor();
    if (!id) return;
    modal = null;
    lineUpOne(id);
  },
  pitch: () => {
    const id = keepSponsor();
    if (!id) return;
    modal = null;
    dialog.close();
    location.hash = "#funding";
    openContact(id);
    scrollTo(0, 0);
  },
  "line-up-more": () => {
    const next = leads.nextUp(data, 5);
    if (next.length) change(`${next.length} in today's line-up`, (f) => next.forEach((c) => leads.lineUp(f.contacts.find((x) => x.id === c.id)!, now)));
  },
  // From a shirt's card on the Funding tab to its people and calls.
  lead: () => {
    if (side?.card.kind !== "contact") return;
    const { id } = side.card;
    if (!finish()) return;
    side = null;
    location.hash = "#sponsors";
    openLead(id);
  },
  "step-done": () => {
    const { card } = modal!;
    if (card.kind !== "step") return;
    modal = null;
    change("the step", (f) => void tick(f.opening, card.id));
  },
};

function withContact(what: string, edit: (c: Contact, f: Funding) => void) {
  if (side?.card.kind !== "contact") return;
  const { id } = side.card;
  const name = contactOf(id)!.name;
  side = null;
  change(`${name}, ${what}`, (f) => edit(f.contacts.find((c) => c.id === id)!, f));
}

function withGift(what: string, edit: (g: Gift, f: Funding) => void) {
  if (modal?.card.kind !== "gift") return;
  const { id } = modal.card;
  const name = giftOf(id)!.name || "a gift";
  modal = null;
  change(`${name}, ${what}`, (f) => edit(f.gifts.find((g) => g.id === id)!, f));
}

/** The names behind "38 monthly donors", clicked in the month above: they're in the full list. */
function showPeople(key: string) {
  Object.assign(view.filter, { side: "", category: "", search: "" });
  view.people = key;
  view.open[key] = true;
  setTimeout(() => part("found").querySelector(`[data-people="${key}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
}

let dragged = false;
root.addEventListener("click", (e) => {
  if (dragged) return;
  const target = e.target as HTMLElement;
  if (target === dialog) return dialog.close(); // next to the card
  const el = target.closest<HTMLElement>("button");
  if (!el) return;
  const { month, side: money, fold, people, expense } = el.dataset;
  if (month || fold || people || money != null && el.closest(".filter")) {
    if (month) view.month = month < firstMonth(entries(data, now), now) ? view.month : month;
    if (fold) view.open[fold] = el.getAttribute("aria-expanded") !== "true";
    if (people) {
      view.people = view.people === people ? null : people;
      if (!el.closest("#found")) showPeople(people);
    }
    if (money != null) view.filter.side = money as "" | "in" | "out";
    const again = [...el.attributes].find((x) => /^data-(month|fold|people|side)$/.test(x.name))!;
    const where = el.closest("[id]")!.id;
    renderMoney();
    return part(where).querySelector<HTMLElement>(`[${again.name}="${again.value}"]`)?.focus({ preventScroll: true });
  }
  if (expense) return openExpense(expense);
  const { lead, current, lineup, group, crmFilter, template, club, prio } = el.dataset;
  if (lead) return openLead(lead);
  if (club) {
    // From a sponsor's card: what was changed on it is saved first.
    if (modal?.card.kind === "sponsor" && modal.card.id && !keepSponsor()) return;
    return openClub(club);
  }
  if (prio) {
    const p = Number(prio) as leads.Priority;
    crmView.prio[p] = el.getAttribute("aria-expanded") !== "true";
    part("crm-found").innerHTML = crm.found(data, now, crmView);
    return part("everyone").querySelector<HTMLElement>(`[data-prio="${prio}"]`)?.focus({ preventScroll: true });
  }
  if (current) {
    crmView.current = current;
    return renderCrm();
  }
  if (lineup) return lineUpOne(lineup);
  if (group || crmFilter != null) {
    if (group) crmView.open[group as leads.Group] = el.getAttribute("aria-expanded") !== "true";
    else crmView.filter = crmFilter as crm.CrmView["filter"];
    part("crm-found").innerHTML = crm.found(data, now, crmView);
    if (crmFilter != null) part("everyone").querySelectorAll<HTMLElement>("[data-crm-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.crmFilter === crmFilter)));
    return part("everyone").querySelector<HTMLElement>(group ? `[data-group="${group}"]` : `[data-crm-filter="${crmFilter}"]`)?.focus({ preventScroll: true });
  }
  if (template) {
    const t = data.templates?.find((x) => x.id === template) ?? null;
    return openDialog({ kind: "template", id: t && t.id }, crm.templateAnswers(t));
  }
  const { do: action, shirt, open, kind, gift, in: paidIn, correction, undone, gear, pick, date } = el.dataset;
  if (action) return actions[action](el);
  if (pick) {
    const input = el.closest("form")!.querySelector<HTMLInputElement>(`[name="${pick}"]`)!;
    input.value = input.value === date ? "" : date!;
    return void input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (shirt === "network" || open === "network") return openSide({ kind: "network" });
  if (shirt) return openContact(shirt);
  if (open) return kind === "step" ? openStep(open) : jumpTo(open);
  if (gift) return openGift(gift);
  if (paidIn) {
    const g = giftOf(paidIn)!;
    return change(`${g.name || "a donor"}, ${isDonor(g) ? "first payment" : "it's in"}`, (f) => void (f.gifts.find((x) => x.id === paidIn)!.from = now));
  }
  if (correction) return change("the correction", (f) => void (f.corrections = f.corrections.filter((c) => c.id !== correction)));
  if (undone) return change("the step", (f) => void tick(f.opening, undone));
  if (gear) return tickGear(gear);
});

/** Opens a contact's card, and scrolls up to it when the click was further down the page. */
function jumpTo(id: string) {
  openContact(id);
  if (part("side").getBoundingClientRect().top < 0) scrollTo({ top: 0, behavior: "smooth" });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && side && !dialog.open) {
    side = null;
    render();
  }
});

// ---------- Dragging ----------

let drag: { el: HTMLElement; id: string; x: number; y: number; moving: boolean } | null = null;

root.addEventListener("pointerdown", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-shirt]");
  if (!el || e.button) return;
  const c = contactOf(el.dataset.shirt!);
  if (c && !isLocked(data, c)) drag = { el, id: c.id, x: e.clientX, y: e.clientY, moving: false };
});
root.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const [x, y] = [e.clientX - drag.x, e.clientY - drag.y];
  if (!drag.moving) {
    if (Math.hypot(x, y) < 5) return;
    drag.moving = true;
    drag.el.setPointerCapture(e.pointerId);
    drag.el.classList.add("drag");
  }
  drag.el.style.translate = `${x}px ${y}px`;
});
root.addEventListener("pointerup", (e) => {
  if (!drag) return;
  const { id, moving } = drag;
  drag = null;
  if (!moving) return; // a normal click
  // The browser still sends a click after a drag: that one doesn't count.
  dragged = true;
  setTimeout(() => (dragged = false));
  const field = part("pitch").getBoundingClientRect();
  const stage = stageAt(e.clientX - field.left, e.clientY - field.top, field.width, field.height);
  const open = side?.card.kind === "contact" && side.card.id === id;
  if (stage === (open ? Number(side!.answers.stage) : contactOf(id)!.stage)) return renderPlay();
  openContact(id, stage);
});
root.addEventListener("pointercancel", () => {
  drag = null;
  renderPlay();
});

let frame = 0;
addEventListener("resize", () => {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => data && part("pitch").clientWidth && renderPlay(undefined, false));
});

start();
