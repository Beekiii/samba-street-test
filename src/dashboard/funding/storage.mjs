// The test version of the funding dashboard: with `npm run dev` it reads and saves a file on the
// laptop instead of the real data, which is online (see online.ts). The website has nothing of this.
// FUNDING_DIR is the folder with that funding.json. Before the first change of each day it's
// copied to the folder backups next to it.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { problem } from "./check.mjs";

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
  if (!existsSync(FILE)) throw new Trouble(404, `This is the test version, and ${FILE} doesn't exist. The real dashboard is on sambastreet.charity/dashboard/funding.`);
  const text = readFileSync(FILE, "utf8");
  try {
    return JSON.parse(text);
  } catch (e) {
    const last = existsSync(BACKUPS) && readdirSync(BACKUPS).filter((f) => f.endsWith(".json")).sort().pop();
    const help = last ? ` The last backup is ${join(BACKUPS, last)}.` : "";
    throw new Trouble(500, `${FILE} is damaged (${e.message}). Nothing was changed.${help}`);
  }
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

/** Adds /dashboard/funding/data and /dashboard/funding/sheet (the made-up linked sheet) to the dev server. */
export function fundingStorage(server) {
  server.middlewares.use("/dashboard/funding/sheet", (req, res) => {
    const host = (req.headers.host ?? "").replace(/:\d+$/, "");
    const file = join(FOLDER, "sheet.json");
    const [status, content] = !["localhost", "127.0.0.1", "[::1]"].includes(host) ? [403, { message: "Only on this laptop." }]
      : !existsSync(file) ? [404, { message: `This is the test version, and ${file} doesn't exist.` }]
      : [200, JSON.parse(readFileSync(file, "utf8"))];
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(content));
  });
  server.middlewares.use("/dashboard/funding/data", async (req, res) => {
    const send = (status, content) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(content));
    };
    try {
      // Only this page, on this laptop. Other websites open in the same browser get nothing.
      const { host = "", origin } = req.headers;
      if (!["localhost", "127.0.0.1", "[::1]"].includes(host.replace(/:\d+$/, ""))) throw new Trouble(403, "Only on this laptop.");
      if (origin && origin !== `http://${host}`) throw new Trouble(403, "Only from the dashboard itself.");

      if (req.method === "GET") return send(200, read());
      if (req.method !== "PUT" || !origin) throw new Trouble(405, "Only the dashboard can save.");
      send(200, save(await body(req)));
    } catch (e) {
      send(e.status ?? 500, { message: e.message, ...e.extra });
    }
  });
}
