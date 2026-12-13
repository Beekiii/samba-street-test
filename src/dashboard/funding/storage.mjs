// Reads and saves the funding dashboard's data. This only exists while `astro dev` runs (see
// astro.config.mjs): the public website has nothing of it.
// Everything is in private/funding.json, which git ignores. Before the first change of each day
// the file is copied to private/backups/.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** FUNDING_DIR points to another folder, to try things out without touching the real data. */
export const FOLDER = resolve(process.env.FUNDING_DIR ?? "private");
const FILE = join(FOLDER, "funding.json");
const BACKUPS = join(FOLDER, "backups");

// Something went wrong that the page should show. `status` is the HTTP status.
class Trouble extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

function read() {
  if (!existsSync(FILE)) throw new Trouble(404, `There is no data yet: ${FILE} doesn't exist.`);
  const text = readFileSync(FILE, "utf8");
  try {
    return JSON.parse(text);
  } catch (e) {
    const last = existsSync(BACKUPS) && readdirSync(BACKUPS).filter((f) => f.endsWith(".json")).sort().pop();
    const help = last ? ` The last backup is ${join(BACKUPS, last)}.` : "";
    throw new Trouble(500, `${FILE} is damaged (${e.message}). Nothing was changed.${help}`);
  }
}

// A last check before anything is written, so a mistake in the page can't empty the file.
function problem(data) {
  const isDate = (d) => d == null || (/^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)));
  if (!Number.isInteger(data?.rev)) return "the version number is missing";
  if (!data.plan?.pays?.length) return "the plan is missing";
  for (const list of ["opening", "contacts", "gifts", "corrections"]) {
    if (!Array.isArray(data[list])) return `the list "${list}" is missing`;
  }
  for (const c of data.contacts) {
    if (!c.id || !["out", 0, 1, 2, 3, 4].includes(c.stage)) return `${c.name || "a shirt"} has no place on the pitch`;
    if (!isDate(c.due) || !isDate(c.since)) return `${c.name || "a shirt"} has a wrong date`;
  }
  for (const g of data.gifts) {
    if (!g.id || !(g.amount > 0)) return `the gift of ${g.name || "someone"} has no amount`;
    if (!isDate(g.yes) || !isDate(g.from) || !isDate(g.until)) return `the gift of ${g.name || "someone"} has a wrong date`;
  }
  for (const c of data.corrections) {
    if (!Number.isFinite(c.amount) || !c.date || !isDate(c.date)) return "a correction is incomplete";
  }
  return null;
}

function save(data) {
  const wrong = problem(data);
  if (wrong) throw new Trouble(400, `Not saved: ${wrong}.`);
  const current = read();
  if (current.rev !== data.rev) throw new Trouble(409, "Changed in another window.", { current });

  mkdirSync(BACKUPS, { recursive: true });
  const now = new Date();
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  const backup = join(BACKUPS, `${day}.json`);
  if (!existsSync(backup)) copyFileSync(FILE, backup);

  // Write next to it and swap, so a crash halfway never leaves half a file.
  const next = { ...data, rev: data.rev + 1 };
  writeFileSync(`${FILE}.new`, JSON.stringify(next, null, 2) + "\n");
  renameSync(`${FILE}.new`, FILE);
  return { rev: next.rev };
}

async function body(req) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > 5e6) throw new Trouble(413, "Not saved: too much data.");
    parts.push(part);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch {
    throw new Trouble(400, "Not saved: the data didn't arrive in one piece.");
  }
}

/** Adds /dashboard/funding/data (and the captain's shirt) to the dev server. */
export function fundingStorage(server) {
  server.middlewares.use("/dashboard/funding", async (req, res, next) => {
    const path = req.url.split("?")[0];
    if (path !== "/data" && path !== "/captain.png") return next();
    const send = (status, content, type = "application/json") => {
      res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
      res.end(type === "application/json" ? JSON.stringify(content) : content);
    };
    try {
      // Only this page, on this laptop. Other websites open in the same browser get nothing.
      const { host = "", origin } = req.headers;
      if (!["localhost", "127.0.0.1", "[::1]"].includes(host.replace(/:\d+$/, ""))) throw new Trouble(403, "Only on this laptop.");
      if (origin && origin !== `http://${host}`) throw new Trouble(403, "Only from the dashboard itself.");

      if (path === "/captain.png") {
        const file = join(FOLDER, "captain.png");
        if (!existsSync(file)) throw new Trouble(404, "No picture.");
        return send(200, readFileSync(file), "image/png");
      }
      if (req.method === "GET") return send(200, read());
      if (req.method !== "PUT" || !origin) throw new Trouble(405, "Only the dashboard can save.");
      send(200, save(await body(req)));
    } catch (e) {
      send(e.status ?? 500, { message: e.message, ...e.extra });
    }
  });
  stopWhenIdle(server);
}

// Started from the Dock there is no window to close, so the server stops by itself once the page
// has been closed for a while. FUNDING_STOP_AFTER is that time in minutes.
let timer;
function stopWhenIdle(server) {
  clearInterval(timer);
  const minutes = Number(process.env.FUNDING_STOP_AFTER);
  if (!minutes) return;
  // Counting checks instead of looking at the clock: after a night's sleep the laptop gets the
  // full time again to reconnect the page.
  let idle = 0;
  timer = setInterval(() => {
    idle = server.ws.clients.size ? 0 : idle + 1;
    if (idle >= 10) process.exit(0);
  }, minutes * 6000);
}
