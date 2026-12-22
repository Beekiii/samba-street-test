// Checks the logic of the Sponsors tab, with made-up names.
// Run: node --test src/dashboard/funding/leads.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answered, clubsOf, clubTable, fill, fromRow, grouped, groupOf, lineUp, lineup, logTouch, mailto, mergeClubs, nextUp, parseList, reached,
  applyUpdate, fromSheet, tabKind, readPriority, samePerson, sheetIdOf, sizeOf, stats, workday,
} from "./leads.ts";
import type { Contact, Funding } from "./numbers.ts";

const NOW = "2027-01-12"; // a Tuesday
const contact = (c: Partial<Contact>): Contact => ({
  id: c.name ?? "c", name: "Someone", route: "business", stage: 0, turn: null, next: "", due: null, since: null, ...c,
});
const funding = (contacts: Contact[], registered = true): Funding => ({
  rev: 1, name: "Test",
  plan: { donors: 10, gift: 10, pays: [{ name: "Coach", amount: 800 }], half: "2027-03-01", kickoff: "2027-04-06" },
  opening: [{ id: "registration", name: "Registration", turn: "them", next: "Registers", done: registered ? "2026-12-15" : null }],
  contacts, gifts: [], corrections: [],
});

test("the next working day skips the weekend", () => {
  assert.equal(workday("2027-01-12"), "2027-01-13");
  assert.equal(workday("2027-01-15"), "2027-01-18"); // Friday → Monday
  assert.equal(workday("2027-01-16"), "2027-01-18"); // Saturday → Monday
});

test("groups: late, today, this week, theirs, and their ball rolling back", () => {
  const g = (c: Partial<Contact>) => groupOf(contact(c), NOW);
  assert.equal(g({ turn: "us", due: "2027-01-08", stage: 1 }), "late");
  assert.equal(g({ turn: "us", due: NOW, stage: 1 }), "today");
  assert.equal(g({ turn: "us", due: null, stage: 1 }), "today");
  assert.equal(g({ turn: "us", due: "2027-01-15", stage: 1 }), "week");
  assert.equal(g({ turn: "us", due: "2027-01-19", stage: 1 }), "later");
  assert.equal(g({ turn: "them", due: "2027-01-19", stage: 1 }), "theirs");
  assert.equal(g({ turn: "them", due: "2027-01-11", stage: 1 }), "late"); // rolled back yesterday
  assert.equal(g({ stage: 0 }), "bench");
  assert.equal(g({ stage: 4 }), "signed");
  assert.equal(g({ stage: "out" }), "no");
});

test("the line-up: late first, skipped at the back, done today apart, businesses wait for the registration", () => {
  const late = contact({ name: "Late", stage: 1, turn: "us", due: "2027-01-08" });
  const today = contact({ name: "Today", stage: 1, turn: "us", due: NOW });
  const skipped = contact({ name: "Skipped", stage: 1, turn: "us", due: "2027-01-05" });
  const done = contact({ name: "Done", stage: 1, turn: "them", due: "2027-01-19", log: [{ date: NOW, kind: "email", text: "Sent" }] });
  const club = contact({ name: "Club", route: "clubs", stage: 1, turn: "us", due: NOW });
  const parents = contact({ name: "Parents", route: "parents", stage: 1, turn: "us", due: NOW });
  const l = lineup(funding([late, today, skipped, done, club, parents]), NOW, ["Skipped"]);
  assert.deepEqual(l.todo.map((c) => c.name), ["Late", "Today", "Club", "Skipped"]);
  assert.deepEqual(l.done.map((c) => c.name), ["Done"]);
  // Before the registration only the club plays.
  assert.deepEqual(lineup(funding([late, club]), NOW).todo.map((c) => c.name), ["Late", "Club"]);
  assert.deepEqual(lineup(funding([late, club], false), NOW).todo.map((c) => c.name), ["Club"]);
});

test("next up: whoever sponsors a club first, then the order they came in", () => {
  const f = funding([contact({ name: "B" }), contact({ name: "A" }), contact({ name: "C", club: "VV Example" }), contact({ name: "D", stage: 1 })]);
  assert.deepEqual(nextUp(f, 2).map((c) => c.name), ["C", "B"]);
});

test("the order: priority first, then the most clubs, then the order of the list", () => {
  const f = funding([
    contact({ name: "Later, four clubs", priority: 3, clubs: ["A", "B", "C", "D"] }),
    contact({ name: "Next, one club", priority: 2, clubs: ["A"] }),
    contact({ name: "Start, one club", priority: 1, clubs: ["A"] }),
    contact({ name: "No priority, two clubs", clubs: ["A", "B"] }), // counts as next
    contact({ name: "Start, two clubs", priority: 1, clubs: ["A", "B"] }),
  ]);
  const order = ["Start, two clubs", "Start, one club", "No priority, two clubs", "Next, one club", "Later, four clubs"];
  assert.deepEqual(nextUp(f, 9).map((c) => c.name), order);
  assert.deepEqual(grouped(f.contacts, NOW).bench.map((c) => c.name), order);
});

test("the clubs of a business: the list, or one club from before", () => {
  assert.deepEqual(clubsOf(contact({ club: " VV Old " })), ["VV Old"]);
  assert.deepEqual(clubsOf(contact({ clubs: ["VV One", "FC Two"], club: "VV Old" })), ["VV One", "FC Two"]);
  assert.deepEqual(clubsOf(contact({})), []);
});

test("no answer: call again on the next working day, and off the bench", () => {
  const c = contact({ stage: 0, turn: "us", next: "First call", due: NOW });
  logTouch(c, { kind: "call", outcome: "none", note: "", next: "", due: "2027-01-13" }, NOW);
  assert.equal(c.stage, 1);
  assert.equal(c.turn, "us");
  assert.equal(c.next, "Call again");
  assert.equal(c.due, "2027-01-13");
  assert.deepEqual(c.log, [{ date: NOW, kind: "call", text: "No answer", outcome: "none" }]);
  assert.equal(c.history!.length, 1);
});

test("an email: their ball for a week; an offer never goes back; a no ends it", () => {
  const c = contact({ stage: 3, turn: "us", next: "Send the offer", due: NOW });
  logTouch(c, { kind: "email", outcome: "sent", note: "", next: "", due: "2027-01-19", template: "t1" }, NOW);
  assert.equal(c.stage, 3);
  assert.equal(c.turn, "them");
  assert.equal(c.next, "Answers the email");
  assert.equal(c.log![0].template, "t1");
  logTouch(c, { kind: "call", outcome: "no", note: "No budget", next: "x", due: NOW }, NOW);
  assert.equal(c.stage, "out");
  assert.equal(c.turn, null);
  assert.equal(c.next, "");
  assert.equal(c.log![0].text, "No budget");
});

test("a yes is only logged: the goal is filled in on the pitch", () => {
  const c = contact({ stage: 2, turn: "us", next: "Call", due: NOW });
  logTouch(c, { kind: "call", outcome: "yes", note: "", next: "", due: "" }, NOW);
  assert.equal(c.stage, 2);
  assert.equal(c.turn, "us");
  assert.equal(c.log!.length, 1);
});

test("into the line-up: a first call, or the step that was already there", () => {
  const fresh = contact({});
  lineUp(fresh, NOW);
  assert.deepEqual([fresh.turn, fresh.next, fresh.due], ["us", "First call", NOW]);
  const busy = contact({ stage: 2, turn: "us", next: "Send the plan", due: "2027-01-20" });
  lineUp(busy, NOW);
  assert.deepEqual([busy.next, busy.due], ["Send the plan", NOW]);
});

test("reached and answered", () => {
  const c = contact({ stage: "out", history: [{ date: NOW, stage: 2, turn: "us", next: "" }] });
  assert.equal(reached(c), 2);
  assert.equal(answered(contact({ stage: 1, log: [{ date: NOW, kind: "call", text: "", outcome: "none" }] })), false);
  assert.equal(answered(contact({ stage: 1, log: [{ date: NOW, kind: "call", text: "", outcome: "later" }] })), true);
});

test("templates are filled in, and the mail link is encoded", () => {
  const c = contact({ name: "Bakery & Sons", club: "VV Example", people: [{ name: "Anna de Vries" }] });
  assert.equal(fill("Hi {person}, {name} sponsors {club}.", c), "Hi Anna, Bakery & Sons sponsors VV Example.");
  assert.equal(fill("{club}", contact({ clubs: ["VV One", "FC Two"] })), "VV One and FC Two");
  assert.equal(fill("{club}", contact({ clubs: ["VV One", "FC Two", "SV Three"] })), "VV One, FC Two and SV Three");
  assert.equal(mailto("a@b.nl", "Hi & bye", "Line 1\nLine 2"), "mailto:a@b.nl?subject=Hi%20%26%20bye&body=Line%201%0ALine%202");
});

test("pasting a list: with a header row, without one, and the doubles are skipped", () => {
  const withHeader = "Naam\tPlaats\tContactpersoon\tTelefoon\tClub\nBakery One\tAmstelveen\tAnna\t06 1\tVV Example\nBakery One\tX\nVV Other\tUithoorn";
  const a = parseList(withHeader, []);
  assert.equal(a.rows.length, 2);
  assert.deepEqual(a.rows[0], { name: "Bakery One", route: "business", clubs: ["VV Example"], place: "Amstelveen", website: "", person: { name: "Anna", phone: "06 1" }, level: "" });
  assert.equal(a.rows[1].route, "clubs"); // VV … is a club
  assert.equal(a.rows[1].person, null);
  assert.deepEqual(a.skipped, ["Bakery One"]);

  const plain = parseList("Garage Two;Business;SV Example;Rob;rob@x.nl;0297;Uithoorn;garage.nl\nGarage three", [contact({ name: "garage three" })]);
  assert.deepEqual(plain.rows, [{ name: "Garage Two", route: "business", clubs: ["SV Example"], place: "Uithoorn", website: "garage.nl", person: { name: "Rob", email: "rob@x.nl", phone: "0297" }, level: "" }]);
  assert.deepEqual(plain.skipped, ["Garage three"]);
});

test("pasting a list of club sponsors: several clubs, the priority, the level, and the same website once", () => {
  const text = [
    "Company\tWebsite\tSponsors these clubs\tPriority\tStatus\tSponsor level",
    "Firm A\tfirma.nl\tVV One, FC Two\t1 - Start here\tNot contacted\tMain sponsor",
    "Firm B\t\tVV One\t3 - Later\tNot contacted\tBusiness club",
    "Firm A Two\thttps://www.firma.nl/\tFC Two\t2 - Next\tNot contacted\tSponsor",
    "Firm D\twww.firmd.nl\tFC Two\t2 - Next\tNot contacted\tSponsor",
  ].join("\n");
  const p = parseList(text, [contact({ name: "Elsewhere", website: "https://firmd.nl" })]);
  assert.deepEqual(p.rows[0], { name: "Firm A", route: "business", clubs: ["VV One", "FC Two"], place: "", website: "firma.nl", person: null, priority: 1, level: "Main sponsor" });
  assert.deepEqual([p.rows[1].name, p.rows[1].priority, p.rows[1].clubs], ["Firm B", 3, ["VV One"]]);
  assert.deepEqual(p.skipped, ["Firm A Two"]);
  // Firm D has the website of someone already there: that one gets the club it was missing.
  assert.deepEqual(p.updates, [{ id: "Elsewhere", name: "Elsewhere", fields: { level: "Sponsor", priority: 2, clubs: ["FC Two"] } }]);
  assert.deepEqual(p.clubs, []);

  const c = fromRow(p.rows[0], "x", NOW, "Club sponsor pages, Dec 2026");
  assert.deepEqual([c.clubs, c.priority, c.level, c.stage, c.log], [["VV One", "FC Two"], 1, "Main sponsor", 0, [{ date: NOW, kind: "note", text: "From: Club sponsor pages, Dec 2026" }]]);
  assert.equal(fromRow(p.rows[1], "y", NOW).log![0].text, "Pasted in from a list");
});

test("a list with KvK data: the columns, doubles by KvK number, and newer data for who's already there", () => {
  const head = "Company\tWebsite\tSponsors these clubs\tPriority\tKvK number\tLocation number\tTown\tSector\tEmployees\tNon-mailing\tChecked";
  const text = [
    head,
    "Firm A\tfirma.nl\tVV One\t1 - Start here\t12345678\t000012345678\tSomewhere\tBakeries\t12\tyes\t2027-01-10",
    "Firm A Again\t\tVV One\t1 - Start here\t12345678\t000012345678\tSomewhere\tBakeries\t12\tyes\t2027-01-10", // same KvK number
    "Old Name Garage\t\tFC Two\t2 - Next\t87654321\t\tElsewhere\tGarages\t3\tno\t2027-01-10", // already there
    "Firm C\t\tFC Two\t3 - Later\t\t\t\t\t\t\t", // not in the KvK
  ].join("\n");
  const there = contact({ name: "Old Name Garage", stage: 2, kvk: undefined, people: [{ name: "Rob" }], notes: "Mine", log: [{ date: NOW, kind: "call", text: "Talked", outcome: "info" }] });
  const p = parseList(text, [there]);
  assert.deepEqual(p.rows.map((x) => x.name), ["Firm A", "Firm C"]);
  assert.deepEqual(p.skipped, ["Firm A Again"]);
  const a = fromRow(p.rows[0], "a", NOW);
  assert.deepEqual([a.kvk, a.branch, a.place, a.sector, a.employees, a.noMailing, a.checked], ["12345678", "000012345678", "Somewhere", "Bakeries", 12, true, "2027-01-10"]);
  const c = fromRow(p.rows[1], "c", NOW);
  assert.deepEqual([c.kvk, c.employees, c.noMailing], [undefined, undefined, undefined]);

  // Who's already there only gets the KvK data: their stage, people, notes and calls stay.
  assert.deepEqual(p.updates, [{ id: there.id, name: "Old Name Garage", fields: { kvk: "87654321", sector: "Garages", employees: 3, noMailing: false, checked: "2027-01-10", place: "Elsewhere", priority: 2, clubs: ["FC Two"] } }]);
  applyUpdate(there, p.updates[0].fields);
  assert.deepEqual([there.stage, there.people, there.notes, there.log!.length, there.kvk], [2, [{ name: "Rob" }], "Mine", 1, "87654321"]);

  // The same list again: nothing newer, so nothing to update. A later check with a change is.
  assert.deepEqual(parseList(text, [there]).updates, []);
  const later = parseList(text.replace("Garages\t3\tno\t2027-01-10", "Garages\t25\tno\t2028-01-10"), [there]);
  assert.deepEqual(later.updates[0].fields.employees, 25);
  // Another KvK number for the same name is someone else: left alone.
  assert.deepEqual(parseList(text.replace("87654321", "11112222").replace("2027-01-10", "2028-01-10"), [there]).updates.length, 0);
});

test("a list adds what's missing to who's already there, and never overwrites", () => {
  const there = contact({
    name: "Garage Example", website: "garage.example", clubs: ["VV One"], level: "Main sponsor", priority: 1, stage: 2,
    people: [{ name: "Anna de Vries", phone: "06 12345678" }], notes: "Mine",
  });
  const head = "Company\tWebsite\tContact person\tRole\tPhone\tEmail\tSponsors these clubs\tSponsor level\tPriority";
  const row = (cells: string) => parseList(`${head}\n${cells}`, [there]);
  // Someone new, and a club it didn't have. The level and priority that were there stay.
  const a = row("Garage Example\t\tRob Example\tOwner\t06 99999999\trob@garage.example\tVV One, FC Two\tBoard sponsor\t3 - Later");
  assert.deepEqual(a.updates[0].fields, { clubs: ["VV One", "FC Two"], people: [{ name: "Anna de Vries", phone: "06 12345678" }, { name: "Rob Example", role: "Owner", phone: "06 99999999", email: "rob@garage.example" }] });
  applyUpdate(there, a.updates[0].fields);
  assert.deepEqual([there.stage, there.notes, there.level, there.priority], [2, "Mine", "Main sponsor", 1]);
  // The same row again: nothing new.
  assert.deepEqual(row("Garage Example\t\tRob Example\tOwner\t06 99999999\trob@garage.example\tVV One, FC Two\tBoard sponsor\t3 - Later").updates, []);
  // The same person, written another way: first name only, or the same phone number with +31.
  assert.deepEqual(row("Garage Example\t\tAnna\t\t\t\t\t\t").updates, []);
  assert.deepEqual(row("Garage Example\t\t\t\t+31 6 12345678\t\t\t\t").updates, []);
  assert.equal(samePerson({ name: "Anna" }, { name: "Annabel" }), false);
});

test("the linked Google Sheet: its ID from the link, and its rows as a list", () => {
  assert.equal(sheetIdOf("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/edit#gid=0"), "1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789");
  assert.equal(sheetIdOf("1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789"), "1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789");
  assert.equal(sheetIdOf("https://example.com"), null);
  const text = fromSheet([["Company", "Website", "Sponsors these clubs"], ["Bakery\tOne", "bakery.example", "VV One, FC Two"], ["Line\nbreak"]]);
  assert.equal(text, "Company\tWebsite\tSponsors these clubs\nBakery One\tbakery.example\tVV One, FC Two\nLine break");
  assert.deepEqual(parseList(text, []).rows.map((x) => [x.name, x.clubs]), [["Bakery One", ["VV One", "FC Two"]], ["Line break", []]]);
  // Which tab is which, by the first row. The explanation, or an empty tab, is neither.
  assert.equal(tabKind([["Company", "Website", "Contact person"]]), "companies");
  assert.equal(tabKind([["Club", "Town", "Website"], ["VV One", "Somewhere"]]), "clubs");
  assert.equal(tabKind([["How to fill in"], ["1. Fill in the yellow columns."]]), null);
  assert.equal(tabKind([]), null);
});

test("clubs from the sheet only fill gaps on a club card that's there", () => {
  let n = 0;
  const m = mergeClubs([{ id: "k1", name: "VV One", town: "Somewhere", phone: "06 1" }], [{ name: "vv one", town: "Elsewhere", phone: "06 2", email: "a@b.nl" }, { name: "FC Two", town: "There" }], () => `new${++n}`, true);
  assert.deepEqual(m.list, [{ id: "k1", name: "VV One", town: "Somewhere", phone: "06 1", email: "a@b.nl" }, { id: "new1", name: "FC Two", town: "There" }]);
  assert.deepEqual([m.added, m.updated], [1, 1]);
  assert.equal(mergeClubs(m.list, [{ name: "VV One", town: "Elsewhere" }], () => "x", true).updated, 0);
});

test("sizes from the number of people", () => {
  assert.deepEqual([undefined, 0, 1, 2, 9, 10, 49, 50, 100, 2000].map(sizeOf), ["", "No staff", "1 person", "2–9 people", "2–9 people", "10–49 people", "10–49 people", "50–99 people", "100+ people", "100+ people"]);
});

test("the priority, however it's written", () => {
  assert.deepEqual(["1 - Start here", "2 - Next", "3 - Later", "start", "Backup", "later", "", "maybe"].map(readPriority), [1, 2, 3, 1, 2, 3, undefined, undefined]);
});

test("a list of clubs becomes club cards; a club that's there is filled in again", () => {
  const text = "Club\tTown\tTeams (Aug 2025)\tEmail\tPhone\tPriority\tOther size info\tWebsite or source\tNotes\n"
    + "VV One\tSomewhere\t94\tsp@one.nl\t06 1\t1st choice\tAbout 1,000 players\thttps://one.nl/\tSponsor contact: Jan Example. Has a business club.\n"
    + "FC Two\tElsewhere (North)\t\t\t\t\t\t\t";
  const p = parseList(text, []);
  assert.deepEqual(p.rows, []);
  assert.deepEqual(p.clubs[0], {
    name: "VV One", town: "Somewhere", teams: 94, email: "sp@one.nl", phone: "06 1", contact: "Jan Example",
    website: "https://one.nl/", size: "About 1,000 players", priority: "1st choice", notes: "Has a business club.",
  });
  assert.deepEqual(p.clubs[1], { name: "FC Two", town: "Elsewhere (North)" });

  let n = 0;
  const m = mergeClubs([{ id: "k1", name: "fc two", town: "", notes: "Mine" }], p.clubs, () => `new${++n}`);
  assert.deepEqual([m.added, m.updated], [1, 1]);
  assert.deepEqual(m.list.map((k) => [k.id, k.name, k.town, k.notes]), [["k1", "FC Two", "Elsewhere (North)", "Mine"], ["new1", "VV One", "Somewhere", "Has a business club."]]);
});

test("the clubs with their sponsors: with a card or only named", () => {
  const f = funding([
    contact({ name: "A", clubs: ["VV One", "FC Two"], stage: 1 }),
    contact({ name: "B", clubs: ["VV One"] }),
    contact({ name: "C", club: "SV Old" }),
  ]);
  f.clubs = [{ id: "k", name: "VV One", town: "Somewhere" }, { id: "l", name: "Empty FC", town: "" }];
  assert.deepEqual(clubTable(f).map((k) => [k.name, k.sponsors.length, k.contacted, !!k.card]), [
    ["VV One", 2, 1, true], ["FC Two", 1, 1, false], ["SV Old", 1, 0, false], ["Empty FC", 0, 0, true],
  ]);
});

test("what works", () => {
  const f = funding([
    contact({ name: "A", stage: 4, club: "VV", log: [{ date: "2027-01-11", kind: "email", text: "", template: "t" }] }),
    contact({ name: "B", stage: 1, log: [{ date: "2027-01-12", kind: "call", text: "", outcome: "none" }, { date: "2027-01-11", kind: "email", text: "", template: "t" }] }),
    contact({ name: "C", stage: 0 }),
    contact({ name: "D", route: "clubs", stage: 2 }),
  ]);
  const s = stats(f, NOW, [{ id: "t", name: "Board", subject: "", body: "" }]);
  assert.deepEqual(s.funnel.map((x) => x.count), [3, 2, 2, 1, 1]);
  assert.deepEqual(s.emails, [{ name: "Board", sent: 2, answered: 1 }]);
  assert.deepEqual(s.who[0], { name: "Businesses", asked: 2, signed: 1 });
  assert.deepEqual(s.who[2], { name: "Already sponsor a club", asked: 1, signed: 1 });
  assert.deepEqual([s.week[0].emails, s.week[1].calls, s.weekCalls, s.weekEmails], [2, 1, 1, 2]);
  assert.equal(s.who.length, 3); // no priorities yet, so no rows for them

  assert.deepEqual(s.sizes, []); // no KvK data yet

  f.contacts[0].priority = 1;
  f.contacts[1].priority = 1;
  f.contacts[0].employees = 12;
  f.contacts[1].employees = 30;
  assert.deepEqual(stats(f, NOW).sizes, [{ name: "10–49 people", asked: 2, signed: 1 }]);
  assert.deepEqual(stats(f, NOW).who.slice(3), [
    { name: "Start here", asked: 2, signed: 1 }, { name: "Next", asked: 1, signed: 0 }, { name: "Later", asked: 0, signed: 0 },
  ]);
});
