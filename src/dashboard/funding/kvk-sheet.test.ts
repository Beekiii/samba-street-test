// The KvK lookup inside the sponsor sheet (kvk-sheet.gs), with a stand-in for the KvK and made-up
// companies. Run: node --test src/dashboard/funding/kvk-sheet.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const sandbox: { module: { exports: any } } = { module: { exports: {} } };
vm.runInNewContext(readFileSync(new URL("./kvk-sheet.gs", import.meta.url), "utf8"), sandbox);
const gs = sandbox.module.exports;

type Place = { kvk: string; branch: string; name: string; town: string; main?: boolean; sites?: string[]; people?: number; noMail?: boolean; sector?: string };
const PLACES: Place[] = [
  { kvk: "01234567", branch: "000012345678", name: "Bakkerij Voorbeeld", town: "Testdorp", sites: ["bakkerij-voorbeeld.example"], people: 6, sector: "Bakeries" },
  { kvk: "22222222", branch: "000022222221", name: "Fietsen Proef", town: "Testdorp", main: true, sites: ["fietsenproef.example"], people: 3 },
  { kvk: "22222222", branch: "000022222222", name: "Fietsen Proef", town: "Elders", sites: ["fietsenproef.example"] },
  { kvk: "33333333", branch: "000033333333", name: "Schilder Demo", town: "Testdorp", sites: ["other.example"] },
  { kvk: "33333334", branch: "000033333334", name: "Schilder Demo", town: "Verweg", sites: ["schilderdemo.example"] },
  { kvk: "44444441", branch: "000044444441", name: "Garage Twee", town: "Testdorp" },
  { kvk: "44444442", branch: "000044444442", name: "Garage Twee", town: "Proefstad" },
  { kvk: "55555555", branch: "000055555555", name: "Installatie Ver Weg BV", town: "Verweg", noMail: true },
  { kvk: "66666666", branch: "000066666666", name: "Holding Achternaam", town: "Testdorp", sector: "Holdings" },
];

/** A stand-in for the KvK: searches by name or number, and profiles, as the real one answers. */
function fakeKvk(status = 200) {
  const calls = { search: 0, profile: 0 };
  const get = (url: string) => {
    if (status !== 200) return { status, body: "" };
    const u = new URL(url);
    if (u.pathname.includes("/v2/zoeken")) {
      calls.search++;
      const naam = u.searchParams.get("naam")?.toLowerCase(), nr = u.searchParams.get("kvkNummer");
      const found = PLACES.filter((p) => (nr ? p.kvk === nr : naam && p.name.toLowerCase().includes(naam.split(" ")[0])));
      if (!found.length) return { status: 404, body: '{"fout":[{"code":"IPD5200"}]}' };
      return { status: 200, body: JSON.stringify({ resultaten: found.map((p) => ({ kvkNummer: p.kvk, vestigingsnummer: p.branch, naam: p.name, type: p.main ? "hoofdvestiging" : "nevenvestiging", adres: { binnenlandsAdres: { plaats: p.town } } })) }) };
    }
    calls.profile++;
    const p = PLACES.find((x) => x.branch === u.pathname.split("/").pop());
    if (!p) return { status: 404, body: "" };
    return { status: 200, body: JSON.stringify({
      kvkNummer: p.kvk, vestigingsnummer: p.branch, eersteHandelsnaam: p.name, totaalWerkzamePersonen: p.people ?? 1, indNonMailing: p.noMail ? "Ja" : "Nee",
      adressen: [{ type: "bezoekadres", plaats: p.town }], websites: p.sites ?? [], sbiActiviteiten: [{ sbiOmschrijving: p.sector ?? "Shops", indHoofdactiviteit: "Ja" }],
      eigenaar: { naam: "An Owner" }, // never written down
    }) };
  };
  return { get, calls };
}

const HEAD = ["Company", "Website", "Contact person", "Sponsors these clubs", "KvK number", "Location number", "Town", "Sector", "Employees", "Non-mailing", "Checked", "KvK check"];
const sheet = (...rows: Partial<Record<string, string>>[]) => [HEAD, ...rows.map((r) => HEAD.map((h) => r[h] ?? ""))];
const AREA = new Set(["testdorp", "proefstad"]);

/** Runs the lookup on the rows, and writes into them the way the sheet does. */
function run(values: string[][], { kvk = fakeKvk(), area = AREA, max = 40, clubs = {} as Record<string, string> } = {}) {
  const client = gs.kvkClient("https://kvk.test/api", kvk.get, max);
  const done = gs.lookUpRows(values, client, area, "2027-01-10", (i: number, cells: Record<string, unknown>) => {
    const names: Record<string, string> = { name: "Company", website: "Website", kvk: "KvK number", branch: "Location number", town: "Town", sector: "Sector", employees: "Employees", noMailing: "Non-mailing", checked: "Checked", note: "KvK check" };
    for (const [k, v] of Object.entries(cells)) values[i][HEAD.indexOf(names[k])] = String(v);
  }, clubs);
  return { done, paid: client.paid(), at: (i: number, col: string) => values[i][HEAD.indexOf(col)] };
}

test("a new company is filled in: the KvK number keeps its zero, and the company and contact stay", () => {
  const values = sheet({ Company: "Bakkerij Voorbeeld", Website: "www.bakkerij-voorbeeld.example/", "Contact person": "Sam Example", "Sponsors these clubs": "VV One" });
  const r = run(values);
  assert.deepEqual(values[1], ["Bakkerij Voorbeeld", "www.bakkerij-voorbeeld.example/", "Sam Example", "VV One", "01234567", "000012345678", "Testdorp", "Bakeries", "6", "no", "2027-01-10", ""]);
  assert.deepEqual({ ...r.done }, { found: 1, check: 0, waiting: 0, stopped: false });
  assert.ok(!JSON.stringify(values).includes("An Owner"));
  // Looked up once: the next run leaves it alone and pays nothing.
  assert.equal(run(values).paid, 0);
});

test("a branch near the clubs beats the head office elsewhere, and an empty website is filled in", () => {
  const values = sheet({ Company: "Fietsen Proef" });
  run(values);
  assert.deepEqual([values[1][1], values[1][5], values[1][6]], ["fietsenproef.example", "000022222221", "Testdorp"]);
});

test("our website is stronger than the town", () => {
  const values = sheet({ Company: "Schilder Demo", Website: "schilderdemo.example" });
  const r = run(values);
  assert.deepEqual([r.at(1, "KvK number"), r.at(1, "Town"), r.at(1, "KvK check")], ["33333334", "Verweg", ""]);
});

test("the branch in the town of its own club beats other towns of the area", () => {
  const clubs = gs.clubTownsOf({ Clubs: [["Club", "Town", "Website"], ["VV One", "Testdorp"], ["FC Two", "Proefstad"], ["SV Three", "Elders"]] });
  assert.deepEqual({ ...clubs }, { "vv one": "testdorp", "fc two": "proefstad", "sv three": "elders" });
  const area = new Set(["testdorp", "proefstad", "elders"]);
  // Two in the area with this name: the one in the town of FC Two is the one.
  const values = sheet({ Company: "Garage Twee", "Sponsors these clubs": "fc two" }, { Company: "Fietsen Proef", "Sponsors these clubs": "VV One, SV Three" });
  const r = run(values, { area, clubs });
  assert.deepEqual([r.at(1, "KvK number"), r.at(1, "Town"), r.at(1, "KvK check")], ["44444442", "Proefstad", ""]);
  // Two clubs, two branches at a club: still not sure, so it asks.
  assert.match(r.at(2, "KvK check"), /^2 in the area with this name/);
  // With the KvK number: the branch at its club, not the head office.
  values[2][HEAD.indexOf("KvK number")] = "22222222";
  values[2][HEAD.indexOf("Sponsors these clubs")] = "SV Three";
  run(values, { area, clubs });
  assert.deepEqual([r.at(2, "Location number"), r.at(2, "Town")], ["000022222222", "Elders"]);
  // A club that isn't on the Clubs tab: the area decides, as before.
  const other = sheet({ Company: "Garage Twee", "Sponsors these clubs": "Unknown FC" });
  assert.match(run(other, { area, clubs }).at(1, "KvK check"), /^2 in the area/);
});

test("not sure: the candidates in KvK check, then it waits until a KvK number is filled in", () => {
  const values = sheet({ Company: "Garage Twee" });
  const r = run(values);
  assert.equal(r.at(1, "KvK number"), "");
  assert.match(r.at(1, "KvK check"), /^2 in the area with this name\. Fill in the right KvK number: Garage Twee, Testdorp \(KvK 44444441\) · Garage Twee, Proefstad \(KvK 44444442\)$/);
  assert.deepEqual({ ...r.done }, { found: 0, check: 1, waiting: 0, stopped: false });
  // Waiting for you: no new lookups.
  const again = run(values, { kvk: fakeKvk() });
  assert.deepEqual([again.done.waiting, again.paid], [1, 0]);
  // You fill in the number: the rest comes, and the note goes.
  values[1][HEAD.indexOf("KvK number")] = "44444442";
  run(values);
  assert.deepEqual([r.at(1, "Town"), r.at(1, "Checked"), r.at(1, "KvK check")], ["Proefstad", "2027-01-10", ""]);
});

test("a wrong number says so once, and is tried again when you change it", () => {
  const values = sheet({ Company: "Bakkerij Voorbeeld", "KvK number": "9999999" });
  const r = run(values);
  assert.equal(r.at(1, "KvK check"), "KvK number 09999999 wasn't found. Check the number.");
  assert.equal(run(values).done.waiting, 1);
  values[1][HEAD.indexOf("KvK number")] = "1234567"; // Sheets dropped the zero
  run(values);
  assert.deepEqual([r.at(1, "KvK number"), r.at(1, "KvK check")], ["01234567", ""]);
});

test("not found, found elsewhere only, another registered name, and non-mailing", () => {
  const values = sheet({ Company: "Nobody Here" }, { Company: "Installatie Ver Weg" }, { Company: "Bakkerij Voorbeeld", "KvK number": "66666666" });
  const r = run(values);
  assert.match(r.at(1, "KvK check"), /^Not found in the KvK/);
  // Only one, outside the area: not filled in, because it may be another business.
  assert.match(r.at(2, "KvK check"), /^1 with this name, none in the area\. .*Verweg \(KvK 55555555\)$/);
  assert.deepEqual([r.at(3, "Sector"), r.at(3, "KvK check"), r.at(3, "Company")], ["Holdings", "Registered as Holding Achternaam.", "Bakkerij Voorbeeld"]);
  values[2][HEAD.indexOf("KvK number")] = "55555555";
  run(values);
  assert.equal(r.at(2, "Non-mailing"), "yes");
});

test("without any towns to go by, the only one with that name counts", () => {
  const values = sheet({ Company: "Installatie Ver Weg" });
  const r = run(values, { area: new Set() });
  assert.deepEqual([r.at(1, "KvK number"), r.at(1, "KvK check")], ["55555555", ""]);
});

test("two rows on one KvK location: the second is flagged, not filled in", () => {
  const values = sheet({ Company: "Bakkerij Voorbeeld" }, { Company: "Voorbeeld Bakkerij", Website: "bakkerij-voorbeeld.example" });
  const r = run(values);
  assert.equal(r.at(1, "KvK number"), "01234567");
  assert.deepEqual([r.at(2, "KvK number"), r.at(2, "KvK check")], ["", "The same KvK location (KvK 01234567) as row 2: probably one business, keep one of them."]);
});

test("at most so many paid lookups per run: the rest comes next time", () => {
  const values = sheet({ Company: "Bakkerij Voorbeeld" }, { Company: "Fietsen Proef" }, { Company: "Installatie Ver Weg", "KvK number": "55555555" });
  const first = run(values, { max: 2 });
  assert.deepEqual([first.paid, first.done.found, first.done.stopped], [2, 2, true]);
  assert.equal(gs.summary(first.done), "2 filled in, stopped at 40 lookups: the rest comes next time.");
  const second = run(values, { max: 2 });
  assert.deepEqual([second.paid, second.done.found, second.done.stopped], [1, 1, false]);
});

test("rows without a company, or already checked, are left alone", () => {
  const values = sheet({ Website: "x.example" }, { Company: "Garage Twee", Checked: "2026-12-01" });
  const kvk = fakeKvk();
  const r = run(values, { kvk });
  assert.deepEqual([kvk.calls.search, kvk.calls.profile, r.done.found], [0, 0, 0]);
});

test("a key the KvK refuses stops the run with a clear message", () => {
  assert.throws(() => run(sheet({ Company: "Bakkerij Voorbeeld" }), { kvk: fakeKvk(401) }), /doesn't accept the key/);
});

test("the towns come from the Clubs tab and the Area tab", () => {
  const area = gs.areaOf({ Clubs: [["Club", "Town"], ["VV One", "Testdorp"], ["FC Two", "'s-Proefstad"]], Area: [["Towns around the clubs"], ["Elders"], [""]] });
  assert.deepEqual([...area].sort(), ["elders", "s-proefstad", "testdorp"]);
});
