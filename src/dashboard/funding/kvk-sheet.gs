/**
 * @OnlyCurrentDoc
 *
 * Samba Street: KvK data for the sponsor sheet.
 *
 * Lives inside the sponsor sheet (Extensions > Apps Script), not on the website. When a company is
 * added on the Companies tab, it looks it up in the KvK and fills in the grey columns: KvK number,
 * location number, town, sector, employees, non-mailing and checked. When it isn't sure, it writes
 * why in the column KvK check, with the candidates: fill in the right KvK number and it does the rest.
 * The dashboard then reads the sheet with From the sheet.
 *
 * - The menu KvK > Set up asks for the key once. It's kept in the script's settings, never in a cell.
 * - It looks up every 10 minutes, but not while you're still typing (5 quiet minutes first).
 *   KvK > Look up new companies now does it straight away.
 * - A company is looked up once: a row with Checked filled in is left alone. Empty Checked to look
 *   it up again. Company, Website and the yellow columns are never changed (the website only when
 *   it's empty).
 * - Searching is free; a profile costs €0.02. At most 40 profiles per run.
 * - Owner names from the KvK are never written down: only the fields above.
 * - Which branch: the one in the town of a club in Sponsors these clubs (their towns are on the
 *   Clubs tab), else one in a town of any club (or of the tab Area), else the head office.
 *
 * The same rules as enrich.mjs (the laptop version). Tested in kvk-sheet.test.ts.
 */

var KVK = {
  live: "https://api.kvk.nl/api",
  test: "https://api.kvk.nl/test/api",
  testKey: "l7xx1f2691f2520d487b902f4e0b57a0b197", // KvK's public key for made-up data
};
var MAX_PAID_PER_RUN = 40;
var QUIET_MINUTES = 5;
var COMPANIES = "Companies";
var COLUMNS = {
  name: "Company", website: "Website", clubs: "Sponsors these clubs", kvk: "KvK number", branch: "Location number", town: "Town",
  sector: "Sector", employees: "Employees", noMailing: "Non-mailing", checked: "Checked", note: "KvK check",
};

// ---------- Small helpers ----------

/** "https://www.x.nl/page" is "x.nl": the same website, however it's written. */
function hostOf(url) {
  return String(url || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "");
}

var LEGAL = /\b(b\.?v\.?|n\.?v\.?|v\.?o\.?f\.?|holding|beheer|groep|group|en|de|het|van|der|den|the|and|&)\b/g;
function words(name) {
  return String(name).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(LEGAL, " ").split(/[^a-z0-9]+/).filter(function (w) { return w.length > 1; });
}

/** Do the names belong together? Every word of the shorter name is in the longer one. */
function sameName(a, b) {
  var pair = [words(a), words(b)].sort(function (p, q) { return p.length - q.length; });
  return pair[0].length > 0 && pair[0].every(function (w) {
    return pair[1].some(function (v) { return v === w || (w.length > 4 && (v.indexOf(w) === 0 || w.indexOf(v) === 0)); });
  });
}

function norm(town) { return String(town || "").trim().toLowerCase().replace(/^'s-/, "s-"); }
function digits(text, length) {
  var d = String(text || "").replace(/\D/g, "");
  return d && length ? ("000000000000" + d).slice(-length) : d;
}

/** Town, sector, people and the rest from a profile. */
function fromProfile(p) {
  var addresses = p.adressen || [];
  var visit = addresses.filter(function (a) { return a.type === "bezoekadres"; })[0] || addresses[0];
  var sbi = p.sbiActiviteiten || [];
  var main = sbi.filter(function (s) { return /^ja$/i.test(s.indHoofdactiviteit); })[0] || sbi[0];
  return {
    kvk: p.kvkNummer || "",
    branch: p.vestigingsnummer || "",
    name: p.eersteHandelsnaam || (p.handelsnamen && p.handelsnamen[0] && p.handelsnamen[0].naam) || "",
    town: (visit && visit.plaats) || "",
    sector: (main && main.sbiOmschrijving) || "",
    employees: typeof p.totaalWerkzamePersonen === "number" ? p.totaalWerkzamePersonen : "",
    noMailing: /^ja$/i.test(p.indNonMailing || ""),
    websites: (p.websites || []).map(hostOf).filter(Boolean),
  };
}

// ---------- Talking to the KvK ----------

/**
 * `get(url)` answers { status, body }: UrlFetchApp in the sheet, a stand-in in the tests.
 * Searches are free and kept for this run; profiles are paid, at most `maxPaid` per run.
 */
function kvkClient(base, get, maxPaid) {
  var paid = 0, searches = {}, profiles = {};
  function json(url) {
    var res = get(url);
    if (res.status === 404) return null; // nothing found
    if (res.status === 401 || res.status === 403) throw new Error("The KvK doesn't accept the key. Set it again with KvK > Set up.");
    if (res.status !== 200) throw new Error("The KvK answered " + res.status + ". It tries again in 10 minutes.");
    return JSON.parse(res.body);
  }
  return {
    paid: function () { return paid; },
    full: function () { return paid >= maxPaid; },
    /** Locations (not legal entities: those have no profile) for a name or a KvK number. */
    search: function (params) {
      var q = Object.keys(params).map(function (k) { return k + "=" + encodeURIComponent(params[k]); });
      var url = base + "/v2/zoeken?" + q.concat(["resultatenPerPagina=100", "type=hoofdvestiging", "type=nevenvestiging"]).join("&");
      if (!searches[url]) {
        var found = json(url);
        searches[url] = ((found && found.resultaten) || []).filter(function (r) { return r.vestigingsnummer; }).map(function (r) {
          var at = r.adres && r.adres.binnenlandsAdres;
          return { kvk: r.kvkNummer, branch: r.vestigingsnummer, name: r.naam, town: (at && at.plaats) || "", main: r.type === "hoofdvestiging" };
        });
      }
      return searches[url];
    },
    profile: function (branch) {
      if (!(branch in profiles)) {
        if (paid >= maxPaid) throw new Error("full");
        paid++;
        var p = json(base + "/v1/vestigingsprofielen/" + branch);
        profiles[branch] = p ? fromProfile(p) : null;
      }
      return profiles[branch];
    },
  };
}

// ---------- Choosing the right one ----------

/**
 * Finds a company in the KvK. With a KvK number it's that one; otherwise by name, near its clubs,
 * and the website decides when there's more than one. Near is the towns of the clubs it sponsors
 * (`row.towns`) if one of the branches is there, else the area: the towns of all the clubs.
 * Without any towns to go by, every town counts. Returns the profile, or why not, with the
 * candidates to choose from.
 */
function match(kvk, row, area) {
  var towns = row.towns || new Set();
  var inArea = function (c) { return !area.size || area.has(norm(c.town)); };
  var atClub = function (c) { return towns.has(norm(c.town)); };
  var site = hostOf(row.website);
  // Several in the running: the one with our website, if we have one (each profile is paid).
  var bySite = function (list) {
    if (!site || list.length > 6) return null;
    for (var i = 0; i < list.length; i++) {
      var p = kvk.profile(list[i].branch);
      if (p && p.websites.indexOf(site) >= 0) return p;
    }
    return null;
  };

  if (row.kvk) {
    var list = kvk.search({ kvkNummer: row.kvk });
    var pick = list.filter(function (c) { return c.branch === row.branch; })[0] || list.filter(atClub)[0] || list.filter(inArea)[0]
      || list.filter(function (c) { return c.main; })[0] || list[0];
    if (!pick) return { reason: "KvK number " + row.kvk + " wasn't found. Check the number.", candidates: [] };
    var chosen = kvk.profile(pick.branch);
    return chosen ? { profile: chosen } : { reason: "KvK number " + row.kvk + " has no details in the KvK.", candidates: [] };
  }

  var all = kvk.search({ naam: row.name }).filter(function (c) { return sameName(c.name, row.name); });
  if (!all.length) return { reason: "Not found in the KvK. Fill in the KvK number if you know it (kvk.nl).", candidates: [] };
  var local = all.filter(atClub);
  var near = local.length ? local : all.filter(inArea);
  if (near.length === 1) {
    var profile = kvk.profile(near[0].branch);
    if (profile && site && profile.websites.length && profile.websites.indexOf(site) < 0) {
      // Our website is stronger than the town: is it one of the others?
      var other = bySite(all.filter(function (c) { return c !== near[0]; }));
      if (other) return { profile: other };
      return { profile: profile, reason: "Filled in, but their website in the KvK is " + profile.websites.join(", ") + ". Check it's them.", candidates: [] };
    }
    if (profile) return { profile: profile };
  }
  var found = bySite(near.length ? near : all);
  if (found) return { profile: found };
  return {
    reason: near.length ? near.length + " in the area with this name." : all.length + " with this name, none in the area.",
    candidates: near.length ? near : all,
  };
}

// ---------- The rows ----------

/**
 * Looks up the rows that need it. `values` is the tab as text, with the column names in the first
 * row. `write(i, cells)` puts cells (by column name) in row i of `values`. Returns how it went.
 *
 * A row is looked up when it has a company and no Checked date, unless KvK check already says
 * something about it: then it waits for you, until you fill in (another) KvK number.
 */
function lookUpRows(values, kvk, area, today, write, clubTowns) {
  clubTowns = clubTowns || {};
  var head = values[0].map(function (h) { return String(h).trim(); });
  var col = {};
  Object.keys(COLUMNS).forEach(function (k) { col[k] = head.indexOf(COLUMNS[k]); });
  if (col.name < 0) throw new Error("The Companies tab needs a column called Company.");
  var cell = function (r, k) { return col[k] < 0 ? "" : String(values[r][col[k]] == null ? "" : values[r][col[k]]).trim(); };

  // Which row has which KvK location already: two rows on one location are one business.
  var taken = {};
  for (var r = 1; r < values.length; r++) if (cell(r, "checked") && digits(cell(r, "branch"))) taken[digits(cell(r, "branch"), 12)] = r;

  var done = { found: 0, check: 0, waiting: 0, stopped: false };
  for (var i = 1; i < values.length; i++) {
    var name = cell(i, "name");
    if (!name || cell(i, "checked")) continue;
    var number = digits(cell(i, "kvk"), 8);
    var note = cell(i, "note");
    if (note && (!number || aboutNumber(note, number))) { done.waiting++; continue; }
    if (kvk.full()) { done.stopped = true; break; }

    var m;
    try {
      var towns = new Set(cell(i, "clubs").split(",").map(function (k) { return clubTowns[k.trim().toLowerCase()]; }).filter(Boolean));
      m = match(kvk, { name: name, website: cell(i, "website"), kvk: number, branch: digits(cell(i, "branch"), 12), towns: towns }, area);
    } catch (e) {
      if (e.message === "full") { done.stopped = true; break; }
      throw e;
    }
    var p = m.profile;
    if (p && taken[p.branch] != null && taken[p.branch] !== i) {
      write(i, { note: "The same KvK location (KvK " + p.kvk + ") as row " + (taken[p.branch] + 1) + ": probably one business, keep one of them." });
      done.check++;
      continue;
    }
    if (!p) {
      var list = (m.candidates || []).slice(0, 8).map(function (c) { return c.name + ", " + (c.town || "?") + " (KvK " + c.kvk + ")"; });
      write(i, { note: m.reason + (list.length ? " Fill in the right KvK number: " + list.join(" · ") : "") });
      done.check++;
      continue;
    }
    taken[p.branch] = i;
    var registered = p.name && !sameName(p.name, name) ? "Registered as " + p.name + ". " : "";
    var cells = {
      kvk: p.kvk, branch: p.branch, town: p.town, sector: p.sector, employees: p.employees,
      noMailing: p.noMailing ? "yes" : "no", checked: today, note: (registered + (m.reason || "")).trim(),
    };
    if (!cell(i, "website") && p.websites[0]) cells.website = p.websites[0];
    write(i, cells);
    done.found++;
    if (m.reason) done.check++;
  }
  return done;
}

/** A note about the number filled in now (not one of the candidates): it waits for another number. */
function aboutNumber(note, number) {
  return note.indexOf("KvK number " + number + " ") === 0 || note.indexOf("(KvK " + number + ") as row") >= 0;
}

/** Where each club plays, from the Clubs tab: its name (in small letters) and its town. */
function clubTownsOf(tabs) {
  var rows = tabs.Clubs || [];
  var head = (rows[0] || []).map(function (h) { return String(h).trim(); });
  var club = head.indexOf("Club"), town = head.indexOf("Town");
  var out = {};
  if (club < 0 || town < 0) return out;
  rows.slice(1).forEach(function (r) { if (r[club] && r[town]) out[String(r[club]).trim().toLowerCase()] = norm(r[town]); });
  return out;
}

/** The towns around the clubs: the Town column of the Clubs tab, and a tab Area if there is one. */
function areaOf(tabs) {
  var area = new Set();
  (tabs.Clubs || []).forEach(function (row, i) {
    var t = (tabs.Clubs[0] || []).map(function (h) { return String(h).trim(); }).indexOf("Town");
    if (i > 0 && t >= 0 && row[t]) area.add(norm(row[t]));
  });
  (tabs.Area || []).forEach(function (row) {
    if (row[0] && !/^towns?\b/i.test(String(row[0]).trim())) area.add(norm(row[0]));
  });
  return area;
}

// ---------- In the sheet ----------

function onOpen() {
  SpreadsheetApp.getUi().createMenu("KvK")
    .addItem("Look up new companies now", "lookUpNow")
    .addSeparator()
    .addItem("Set up (the key, and looking up by itself)", "setUp")
    .addItem("Stop looking up by itself", "stopAutomatic")
    .addItem("What it has cost", "showCosts")
    .addToUi();
}

/** Remembers when you last typed, so the automatic lookup waits until you're done with a row. */
function onEdit() {
  PropertiesService.getScriptProperties().setProperty("lastEdit", String(Date.now()));
}

function settings() { return PropertiesService.getScriptProperties(); }

function setUp() {
  var ui = SpreadsheetApp.getUi();
  var had = settings().getProperty("KVK_API_KEY");
  var answer = ui.prompt("The KvK key", had ? "There's already a key. Paste a new one to replace it, or leave this empty to keep it." : "Paste the API key from developers.kvk.nl.", ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  var key = answer.getResponseText().trim().replace(/^KVK_API_KEY=/, "").replace(/^["']|["']$/g, "");
  if (!key && !had) return ui.alert("There's no key yet, so nothing was set up.");
  if (key) {
    // A free search, to know the key works before anything is looked up.
    var res = UrlFetchApp.fetch(KVK.live + "/v2/zoeken?naam=samba&resultatenPerPagina=1", { headers: { apikey: key }, muteHttpExceptions: true });
    if (res.getResponseCode() === 401 || res.getResponseCode() === 403) return ui.alert("The KvK doesn't accept this key. Check that you copied all of it.");
    settings().setProperty("KVK_API_KEY", key);
  }
  prepare();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "lookUpAutomatically") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("lookUpAutomatically").timeBased().everyMinutes(10).create();
  ui.alert("Set up. New companies are looked up by themselves every 10 minutes, once you've stopped typing for 5 minutes. KvK > Look up new companies now does it straight away.");
}

function stopAutomatic() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "lookUpAutomatically") ScriptApp.deleteTrigger(t); });
  SpreadsheetApp.getUi().alert("Stopped. KvK > Look up new companies now still works, and Set up switches it on again.");
}

function showCosts() {
  var all = settings().getProperties();
  var months = Object.keys(all).filter(function (k) { return /^paid-/.test(k); }).sort().map(function (k) {
    return k.slice(5) + ": " + all[k] + " profiles, €" + (all[k] * 0.02).toFixed(2);
  });
  SpreadsheetApp.getUi().alert(months.length ? months.join("\n") + "\n\nPlus the KvK's monthly fee." : "Nothing looked up yet.");
}

/** The KvK check column, text where numbers must keep their zeros, and the notes in the headers. */
function prepare() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(COMPANIES);
  if (!sheet) throw new Error("There's no tab called " + COMPANIES + ".");
  var head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map(function (h) { return h.trim(); });
  if (head.indexOf(COLUMNS.note) < 0) {
    var c = head.length + 1;
    var from = sheet.getRange(1, head.indexOf(COLUMNS.checked) + 1 || head.length);
    from.copyFormatToRange(sheet, c, c, 1, 1);
    sheet.getRange(1, c).setValue(COLUMNS.note).setNote("Filled in by the KvK lookup when it isn't sure, with the candidates. Fill in the right KvK number and it fills in the rest. Empty when all is well.");
    sheet.setColumnWidth(c, 320);
    head.push(COLUMNS.note);
  }
  var name = head.indexOf(COLUMNS.name);
  if (name >= 0) sheet.getRange(1, name + 1).setNote("The name as the club shows it. The KvK lookup never changes it: if the business registered another name, KvK check says so.");
  var rows = sheet.getMaxRows() - 1;
  [COLUMNS.kvk, COLUMNS.branch].forEach(function (k) {
    var i = head.indexOf(k);
    if (i >= 0 && rows > 0) sheet.getRange(2, i + 1, rows).setNumberFormat("@");
  });
  var checked = head.indexOf(COLUMNS.checked);
  if (checked >= 0 && rows > 0) sheet.getRange(2, checked + 1, rows).setNumberFormat("yyyy-mm-dd");
}

function lookUpNow() {
  var done = run(true);
  if (done) SpreadsheetApp.getActive().toast(summary(done), "KvK", 8);
}

function lookUpAutomatically() {
  var last = Number(settings().getProperty("lastEdit") || 0);
  if (Date.now() - last < QUIET_MINUTES * 60e3) return; // still typing
  run(false);
}

function summary(done) {
  var parts = [];
  if (done.found) parts.push(done.found + " filled in");
  if (done.check) parts.push(done.check + " to check (see KvK check)");
  if (done.waiting) parts.push(done.waiting + " waiting for a KvK number");
  if (done.stopped) parts.push("stopped at " + MAX_PAID_PER_RUN + " lookups: the rest comes next time");
  return parts.length ? parts.join(", ") + "." : "Nothing new to look up.";
}

function run(byHand) {
  var key = settings().getProperty("KVK_API_KEY");
  if (!key) {
    if (byHand) SpreadsheetApp.getUi().alert("There's no KvK key yet: choose KvK > Set up first.");
    return null;
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return null; // already looking up
  try {
    var book = SpreadsheetApp.getActive();
    var sheet = book.getSheetByName(COMPANIES);
    if (!sheet || sheet.getLastRow() < 2) return { found: 0, check: 0, waiting: 0, stopped: false };
    prepare();
    var range = sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn());
    var values = range.getDisplayValues();
    var head = values[0].map(function (h) { return h.trim(); });
    var tabs = {};
    ["Clubs", "Area"].forEach(function (n) { var s = book.getSheetByName(n); if (s && s.getLastRow()) tabs[n] = s.getDataRange().getDisplayValues(); });
    var test = settings().getProperty("KVK_TEST") === "yes";
    var kvk = kvkClient(test ? KVK.test : KVK.live, function (url) {
      var res = UrlFetchApp.fetch(url, { headers: { apikey: test ? KVK.testKey : key }, muteHttpExceptions: true });
      return { status: res.getResponseCode(), body: res.getContentText() };
    }, MAX_PAID_PER_RUN);
    var today = Utilities.formatDate(new Date(), "Europe/Amsterdam", "yyyy-MM-dd");
    try {
      return lookUpRows(values, kvk, areaOf(tabs), today, function (i, cells) {
        Object.keys(cells).forEach(function (k) {
          var c = head.indexOf(COLUMNS[k]);
          if (c >= 0) sheet.getRange(i + 1, c + 1).setValue(cells[k]);
        });
      }, clubTownsOf(tabs));
    } finally {
      var month = "paid-" + today.slice(0, 7);
      if (kvk.paid()) settings().setProperty(month, String(Number(settings().getProperty(month) || 0) + kvk.paid()));
    }
  } finally {
    lock.releaseLock();
  }
}

// For the tests on the laptop (kvk-sheet.test.ts); Apps Script has no modules and ignores this.
if (typeof module !== "undefined") module.exports = { hostOf: hostOf, sameName: sameName, fromProfile: fromProfile, kvkClient: kvkClient, match: match, lookUpRows: lookUpRows, areaOf: areaOf, clubTownsOf: clubTownsOf, summary: summary };
