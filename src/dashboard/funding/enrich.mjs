// Adds what the KvK knows to a list of companies, before it's pasted into the Sponsors tab: the
// KvK number, the town, the sector, the number of people and whether they want no unsolicited
// mail. Phone numbers and contact people aren't in the KvK: those come with the first call.
//
//   node src/dashboard/funding/enrich.mjs private/imports/<list>.tsv [--area private/imports/area.txt] [--test]
//
// Writes <list>-kvk.tsv (everyone, ready to paste) and <list>-check.tsv (the ones to look at). Fill
// in the right KvK number in the check file and run it again: that one is taken. The key is
// KVK_API_KEY, in private/.env or the environment; --test uses KvK's test environment instead.
// Searching is free, a profile costs €0.02: profiles are kept in private/kvk-cache.json, so a
// second run never pays twice. Lists, the cache and the key stay in private/, never in the repo.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const TEST_KEY = "l7xx1f2691f2520d487b902f4e0b57a0b197"; // KvK's public key for made-up data
const BASE = { live: "https://api.kvk.nl/api", test: "https://api.kvk.nl/test/api" };
/** Profiles paid for in one run, at most: a mistake can't run up the bill. */
const MAX_PAID = 800;

// ---------- Small helpers ----------

/** "https://www.x.nl/page" is "x.nl": the same website, however it's written. */
export const hostOf = (url = "") => url.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "");

const LEGAL = /\b(b\.?v\.?|n\.?v\.?|v\.?o\.?f\.?|holding|beheer|groep|group|en|de|het|van|der|den|the|and|&)\b/g;
/** The words that make a name: no legal forms, no little words. */
const words = (name) => name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(LEGAL, " ").split(/[^a-z0-9]+/).filter((w) => w.length > 1);

/** Do the names belong together? Every word of the shorter name is in the longer one. */
export function sameName(a, b) {
  const [x, y] = [words(a), words(b)].sort((p, q) => p.length - q.length);
  return x.length > 0 && x.every((w) => y.some((v) => v === w || (w.length > 4 && (v.startsWith(w) || w.startsWith(v)))));
}

const norm = (town = "") => town.trim().toLowerCase().replace(/^'s-/, "s-");

/** Town, sector, people and the rest from a profile. */
export function fromProfile(p) {
  const visit = p.adressen?.find((a) => a.type === "bezoekadres") ?? p.adressen?.[0];
  const main = p.sbiActiviteiten?.find((s) => /^ja$/i.test(s.indHoofdactiviteit)) ?? p.sbiActiviteiten?.[0];
  return {
    kvk: p.kvkNummer ?? "",
    branch: p.vestigingsnummer ?? "",
    name: p.eersteHandelsnaam ?? p.handelsnamen?.[0]?.naam ?? "",
    town: visit?.plaats ?? "",
    sector: main?.sbiOmschrijving ?? "",
    employees: typeof p.totaalWerkzamePersonen === "number" ? p.totaalWerkzamePersonen : null,
    noMailing: /^ja$/i.test(p.indNonMailing ?? ""),
    websites: (p.websites ?? []).map(hostOf).filter(Boolean),
  };
}

// ---------- Talking to the KvK ----------

/**
 * A KvK client. `fetcher` is fetch (or a stand-in in the tests). Searches are free and kept for
 * this run; profiles are paid and kept in `cache` for good.
 */
export function kvkClient({ key, base, fetcher = fetch, cache = { profiles: {} }, maxPaid = MAX_PAID }) {
  let paid = 0;
  const searches = new Map();
  async function get(url) {
    const res = await fetcher(url, { headers: { apikey: key } });
    if (res.status === 404) return null; // nothing found
    if (!res.ok) throw new Error(`The KvK answered ${res.status} for ${url.replace(/naam=[^&]*/, "naam=…")}`);
    return res.json();
  }
  return {
    get paid() { return paid; },
    /** Locations (not legal entities: those have no profile) for a name or a KvK number. */
    async search(params) {
      const q = new URLSearchParams({ ...params, resultatenPerPagina: "100" });
      q.append("type", "hoofdvestiging");
      q.append("type", "nevenvestiging");
      const url = `${base}/v2/zoeken?${q}`;
      if (!searches.has(url)) {
        const found = await get(url);
        searches.set(url, (found?.resultaten ?? []).filter((r) => r.vestigingsnummer).map((r) => ({
          kvk: r.kvkNummer, branch: r.vestigingsnummer, name: r.naam, town: r.adres?.binnenlandsAdres?.plaats ?? "", main: r.type === "hoofdvestiging",
        })));
      }
      return searches.get(url);
    },
    async profile(branch) {
      if (!cache.profiles[branch]) {
        if (paid >= maxPaid) throw new Error(`Stopped after ${paid} profiles, to keep the costs down. Run it again to go on.`);
        paid++;
        const p = await get(`${base}/v1/vestigingsprofielen/${branch}`);
        if (!p) return null;
        cache.profiles[branch] = p;
      }
      return fromProfile(cache.profiles[branch]);
    },
  };
}

// ---------- Choosing the right one ----------

/**
 * Finds a company in the KvK. With a KvK number it's that one; otherwise by name, in the area,
 * and the website decides when there's more than one. A local location beats a head office
 * elsewhere. Returns the profile, or why not, with the candidates to choose from.
 */
export async function match(kvk, row, area) {
  const inArea = (c) => area.has(norm(c.town));
  const site = hostOf(row.website);
  // Several in the running: the one with our website, if we have one (each profile is paid).
  const bySite = async (list) => {
    if (!site || list.length > 6) return null;
    for (const c of list) {
      const p = await kvk.profile(c.branch);
      if (p?.websites.includes(site)) return p;
    }
    return null;
  };

  if (row.kvk) {
    const list = await kvk.search(row.branch ? { vestigingsnummer: row.branch } : { kvkNummer: row.kvk });
    const pick = list.find((c) => c.branch === row.branch) ?? list.find(inArea) ?? list.find((c) => c.main) ?? list[0];
    if (!pick) return { reason: "This KvK number wasn't found", candidates: [] };
    return { profile: await kvk.profile(pick.branch) };
  }

  const all = (await kvk.search({ naam: row.name })).filter((c) => sameName(c.name, row.name));
  if (!all.length) return { reason: "Not found in the KvK", candidates: [] };
  const near = all.filter(inArea);
  if (near.length === 1) {
    const profile = await kvk.profile(near[0].branch);
    if (profile && site && profile.websites.length && !profile.websites.includes(site)) {
      // Our website is stronger than the town: is it one of the others?
      const other = await bySite(all.filter((c) => c !== near[0]));
      if (other) return { profile: other };
      return { profile, reason: `Filled in, but their website in the KvK is ${profile.websites.join(", ")}`, candidates: near };
    }
    return { profile };
  }
  const found = await bySite(near.length ? near : all);
  if (found) return { profile: found };
  return {
    reason: near.length ? `${near.length} in the area with this name` : `${all.length} with this name, none in the area`,
    candidates: near.length ? near : all,
  };
}

// ---------- The list ----------

/** A tab-separated list: the header row, and the rows as objects by column name. */
export function readList(text) {
  const [head, ...lines] = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const columns = head.split("\t").map((c) => c.trim());
  return { columns, rows: lines.map((l) => Object.fromEntries(l.split("\t").map((v, i) => [columns[i], v.trim()]))) };
}

const writeList = (columns, rows) => [columns, ...rows.map((r) => columns.map((c) => String(r[c] ?? "").replace(/[\t\n]/g, " ")))].map((l) => l.join("\t")).join("\n") + "\n";

const NAME = ["Company", "Name", "Naam", "Bedrijf"];
const SITE = ["Website", "Site"];
const KVK = "KvK number", BRANCH = "Location number";
const ADDED = [KVK, BRANCH, "Town", "Sector", "Employees", "Non-mailing", "Checked"];
/** Columns the CRM keeps itself, so they go: the status lives in the dashboard. */
const DROPPED = ["Status"];

/**
 * Every row with what the KvK knows, and the ones to look at. `chosen` are KvK numbers filled in
 * by hand in the check file, by company name.
 */
export async function enrich({ columns, rows }, { kvk, area, today, chosen = {}, log = () => {} }) {
  const nameCol = NAME.find((c) => columns.includes(c));
  if (!nameCol) throw new Error(`The list needs a column called ${NAME.join(" or ")}.`);
  const siteCol = SITE.find((c) => columns.includes(c)) ?? "Website";
  const out = [...columns.filter((c) => !DROPPED.includes(c) && !ADDED.includes(c)), ...ADDED];
  if (!out.includes(siteCol)) out.splice(1, 0, siteCol);
  const done = [];
  const check = [];
  /** Which company got which KvK location: two rows on one location are probably the same business. */
  const taken = new Map();
  for (const [i, r] of rows.entries()) {
    const name = r[nameCol];
    const byHand = chosen[name.toLowerCase()];
    const row = { name, website: r[siteCol] ?? "", kvk: (byHand?.kvk ?? r[KVK] ?? "").replace(/\D/g, ""), branch: (byHand?.branch ?? r[BRANCH] ?? "").replace(/\D/g, "") };
    const m = await match(kvk, row, area);
    const p = m.profile;
    const first = p && taken.get(p.branch);
    if (first) {
      m.reason = `The same KvK location as ${first}: probably one business, keep one of them`;
      m.candidates = [];
    } else if (p) taken.set(p.branch, name);
    const next = { ...r };
    if (p) {
      Object.assign(next, {
        [nameCol]: p.name || name, [siteCol]: r[siteCol] || p.websites[0] || "",
        [KVK]: p.kvk, [BRANCH]: p.branch, Town: p.town, Sector: p.sector,
        Employees: p.employees ?? "", "Non-mailing": p.noMailing ? "yes" : "no", Checked: today,
      });
    }
    done.push(next);
    if (m.reason) {
      check.push({
        Company: name, Website: r[siteCol] ?? "", Why: m.reason,
        Candidates: m.candidates.slice(0, 8).map((c) => `${c.name}, ${c.town || "?"} (KvK ${c.kvk}, location ${c.branch})`).join(" | "),
        [KVK]: "", [BRANCH]: "",
      });
    }
    log(`${i + 1}/${rows.length} ${p ? "✓" : "–"} ${m.reason ? "check" : ""}`);
  }
  return { columns: out, rows: done, check };
}

// ---------- Run from the command line ----------

async function main(argv) {
  const file = argv.find((a) => !a.startsWith("--") && a.endsWith(".tsv"));
  const test = argv.includes("--test");
  const areaFile = argv[argv.indexOf("--area") + 1];
  if (!file) throw new Error("Which list? node src/dashboard/funding/enrich.mjs private/imports/<list>.tsv");
  const env = existsSync("private/.env") ? Object.fromEntries(readFileSync("private/.env", "utf8").split(/\r?\n/).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^(["'])(.*)\1$/, "$2")]).filter(([k, v]) => k && v)) : {};
  const key = test ? TEST_KEY : process.env.KVK_API_KEY ?? env.KVK_API_KEY;
  if (!key) throw new Error("No KVK_API_KEY: put KVK_API_KEY=… in private/.env, or use --test.");

  const area = new Set(argv.includes("--area") && areaFile ? readFileSync(areaFile, "utf8").split(/\r?\n/).map(norm).filter(Boolean) : []);
  const CACHE = test ? "private/kvk-cache-test.json" : "private/kvk-cache.json";
  const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : { profiles: {} };
  const checkFile = file.replace(/\.tsv$/, "-check.tsv");
  const chosen = {};
  if (existsSync(checkFile)) {
    for (const r of readList(readFileSync(checkFile, "utf8")).rows) {
      if (r[KVK]?.replace(/\D/g, "")) chosen[r.Company.toLowerCase()] = { kvk: r[KVK], branch: r[BRANCH] ?? "" };
    }
  }
  const kvk = kvkClient({ key, base: test ? BASE.test : BASE.live, cache });
  const today = new Date().toISOString().slice(0, 10);
  let result;
  try {
    result = await enrich(readList(readFileSync(file, "utf8")), { kvk, area, today, chosen, log: (t) => process.stdout.write(`\r${t}      `) });
  } finally {
    writeFileSync(CACHE, JSON.stringify(cache));
  }
  const kvkFile = file.replace(/\.tsv$/, "-kvk.tsv");
  writeFileSync(kvkFile, writeList(result.columns, result.rows));
  writeFileSync(checkFile, writeList(["Company", "Website", "Why", "Candidates", KVK, BRANCH], result.check));
  const found = result.rows.filter((r) => r[KVK]).length;
  console.log(`\n${found} of ${result.rows.length} found in the KvK. ${result.check.length} to check in ${checkFile}.`);
  console.log(`${kvk.paid} profiles paid for this time: about €${(kvk.paid * 0.02).toFixed(2)}. Paste ${kvkFile} into the dashboard.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`\n${e.message}`);
    process.exit(1);
  });
}
