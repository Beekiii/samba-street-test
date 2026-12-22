// Checks the KvK matching, with made-up companies and a stand-in for the KvK.
// Run: node --test src/dashboard/funding/enrich.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { enrich, hostOf, kvkClient, readList, sameName } from "./enrich.mjs";

type Place = { kvk: string; branch: string; name: string; town: string; main?: boolean; site?: string; people?: number; noMail?: boolean };
const PLACES: Place[] = [
  { kvk: "10000001", branch: "000000000001", name: "Bakkerij Voorbeeld B.V.", town: "Elsewhere", main: true, site: "bakkerij-voorbeeld.nl", people: 80 },
  { kvk: "10000001", branch: "000000000002", name: "Bakkerij Voorbeeld", town: "Hometown", site: "bakkerij-voorbeeld.nl", people: 6 },
  { kvk: "10000002", branch: "000000000003", name: "Garage Example", town: "Hometown", main: true, site: "garage-example.nl", people: 12, noMail: true },
  { kvk: "10000003", branch: "000000000004", name: "Garage Example Twee", town: "Nexttown", main: true, site: "garage-twee.nl" },
  { kvk: "10000004", branch: "000000000005", name: "Drukkerij Sample", town: "Hometown", main: true, site: "sample-print.nl" },
  { kvk: "10000005", branch: "000000000006", name: "Drukkerij Sample", town: "Nexttown", main: true, site: "drukkerij-sample.nl" },
];

/** A stand-in for the KvK: search by name or number, and profiles. Counts what it was asked. */
function fakeKvk() {
  const asked = { searches: 0, profiles: 0 };
  const json = (status: number, body: unknown) => ({ status, ok: status < 300, json: async () => body });
  const fetcher = async (url: string) => {
    const u = new URL(url);
    if (u.pathname.includes("/zoeken")) {
      asked.searches++;
      const naam = u.searchParams.get("naam")?.toLowerCase();
      const kvk = u.searchParams.get("kvkNummer");
      const found = PLACES.filter((p) => (kvk ? p.kvk === kvk : p.name.toLowerCase().includes(naam!.split(" ")[0])));
      if (!found.length) return json(404, { fout: [{ code: "IPD5200" }] });
      return json(200, { resultaten: found.map((p) => ({ kvkNummer: p.kvk, vestigingsnummer: p.branch, naam: p.name, type: p.main ? "hoofdvestiging" : "nevenvestiging", adres: { binnenlandsAdres: { plaats: p.town } } })) });
    }
    asked.profiles++;
    const p = PLACES.find((x) => url.endsWith(x.branch))!;
    return json(200, {
      kvkNummer: p.kvk, vestigingsnummer: p.branch, eersteHandelsnaam: p.name, indNonMailing: p.noMail ? "Ja" : "Nee",
      totaalWerkzamePersonen: p.people, adressen: [{ type: "bezoekadres", plaats: p.town }],
      websites: p.site ? [`www.${p.site}`] : [], sbiActiviteiten: [{ sbiOmschrijving: "Something else", indHoofdactiviteit: "Nee" }, { sbiOmschrijving: "Bakeries", indHoofdactiviteit: "Ja" }],
    });
  };
  return { asked, fetcher };
}

const list = (rows: string[][]) => readList(["Company\tWebsite\tSponsors these clubs\tPriority\tStatus", ...rows.map((r) => r.join("\t"))].join("\n"));
const AREA = new Set(["hometown"]);

test("websites and names", () => {
  assert.equal(hostOf("https://www.Example.nl/sponsors/"), "example.nl");
  assert.equal(sameName("Bakkerij Voorbeeld B.V.", "Bakkerij Voorbeeld"), true);
  assert.equal(sameName("Garage Example Twee", "Garage Example"), true);
  assert.equal(sameName("Drukkerij Sample", "Bakkerij Voorbeeld"), false);
});

test("the local location beats the head office elsewhere, and the columns are filled in", async () => {
  const { fetcher } = fakeKvk();
  const kvk = kvkClient({ key: "k", base: "https://kvk.test/api", fetcher: fetcher as unknown as typeof fetch });
  const r = await enrich(list([["Bakkerij Voorbeeld", "bakkerij-voorbeeld.nl", "VV One", "1 - Start here", "Not contacted"]]), { kvk, area: AREA, today: "2027-01-12" });
  assert.deepEqual(r.columns, ["Company", "Website", "Sponsors these clubs", "Priority", "KvK number", "Location number", "Town", "Sector", "Employees", "Non-mailing", "Checked"]);
  assert.deepEqual(r.rows[0], {
    Company: "Bakkerij Voorbeeld", Website: "bakkerij-voorbeeld.nl", "Sponsors these clubs": "VV One", Priority: "1 - Start here", Status: "Not contacted",
    "KvK number": "10000001", "Location number": "000000000002", Town: "Hometown", Sector: "Bakeries", Employees: 6, "Non-mailing": "no", Checked: "2027-01-12",
  });
  assert.deepEqual(r.check, []);
});

test("one in the area; the website decides between several; the rest goes to the check list", async () => {
  const { fetcher, asked } = fakeKvk();
  const cache = { profiles: {} };
  const kvk = kvkClient({ key: "k", base: "https://kvk.test/api", fetcher: fetcher as unknown as typeof fetch, cache });
  const r = await enrich(list([
    ["Garage Example", "", "VV One", "2 - Next", ""], // only one in the area
    ["Drukkerij Sample", "drukkerij-sample.nl", "VV One", "3 - Later", ""], // two, the website decides (the other town)
    ["Drukkerij Sample", "", "VV Two", "3 - Later", ""], // only one in the area: Hometown
    ["Unknown Shop", "", "VV One", "3 - Later", ""], // not found
  ]), { kvk, area: AREA, today: "2027-01-12" });
  assert.deepEqual(r.rows.map((x) => [x["KvK number"] ?? "", x["Non-mailing"] ?? ""]), [["10000002", "yes"], ["10000005", "no"], ["10000004", "no"], ["", ""]]);
  assert.deepEqual(r.check.map((x) => x.Why), ["Not found in the KvK"]);

  // A second run pays for nothing again.
  const paid = asked.profiles;
  const again = kvkClient({ key: "k", base: "https://kvk.test/api", fetcher: fetcher as unknown as typeof fetch, cache });
  await enrich(list([["Garage Example", "", "", "", ""]]), { kvk: again, area: AREA, today: "2027-01-12" });
  assert.equal(asked.profiles, paid);
  assert.equal(again.paid, 0);
});

test("several and no website: to the check list with the candidates; a KvK number filled in by hand is taken", async () => {
  const { fetcher } = fakeKvk();
  const kvk = kvkClient({ key: "k", base: "https://kvk.test/api", fetcher: fetcher as unknown as typeof fetch });
  const area = new Set(["hometown", "nexttown"]);
  const r = await enrich(list([["Drukkerij Sample", "", "", "", ""]]), { kvk, area, today: "2027-01-12" });
  assert.equal(r.check[0].Why, "2 in the area with this name");
  assert.match(r.check[0].Candidates, /Drukkerij Sample, Hometown \(KvK 10000004, location 000000000005\) \| Drukkerij Sample, Nexttown/);
  assert.equal(r.rows[0]["KvK number"], undefined);

  const chosen = { "drukkerij sample": { kvk: "10000005", branch: "" } };
  const again = await enrich(list([["Drukkerij Sample", "", "", "", ""]]), { kvk, area, today: "2027-01-12", chosen });
  assert.deepEqual([again.rows[0]["KvK number"], again.rows[0].Town, again.check.length], ["10000005", "Nexttown", 0]);
});

test("a website in the KvK that's not ours: filled in, and on the check list to look at", async () => {
  const { fetcher } = fakeKvk();
  const kvk = kvkClient({ key: "k", base: "https://kvk.test/api", fetcher: fetcher as unknown as typeof fetch });
  const r = await enrich(list([["Garage Example", "other-site.nl", "", "", ""]]), { kvk, area: AREA, today: "2027-01-12" });
  assert.equal(r.rows[0]["KvK number"], "10000002");
  assert.match(r.check[0].Why, /their website in the KvK is garage-example\.nl/);
});

test("two rows on one KvK location: the second goes to the check list", async () => {
  const { fetcher } = fakeKvk();
  const kvk = kvkClient({ key: "k", base: "https://kvk.test/api", fetcher: fetcher as unknown as typeof fetch });
  const r = await enrich(list([["Garage Example", "", "", "", ""], ["Garage Example BV", "garage-example.nl", "", "", ""]]), { kvk, area: AREA, today: "2027-01-12" });
  assert.deepEqual(r.check.map((x) => [x.Company, x.Why]), [["Garage Example BV", "The same KvK location as Garage Example: probably one business, keep one of them"]]);
});

test("a cap on what's paid in one run", async () => {
  const { fetcher } = fakeKvk();
  const kvk = kvkClient({ key: "k", base: "https://kvk.test/api", fetcher: fetcher as unknown as typeof fetch, maxPaid: 1 });
  await assert.rejects(enrich(list([["Garage Example", "", "", "", ""], ["Bakkerij Voorbeeld", "", "", "", ""]]), { kvk, area: AREA, today: "2027-01-12" }), /Stopped after 1 profiles/);
});
