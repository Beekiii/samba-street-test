// The stand on the homepage: who has which seat and which advertising board. The names are
// read from data/seats.csv and data/boards.csv while the site is built. A mistake in one of
// the files stops the build, so it never goes online.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseCsv } from "./dashboard/finances";
import { STAND } from "./site";

const LOGOS = "public/images/boards";

/** The rows of a file, by the number in their first column: { 32: { seat: "32", name: "vHb" } }. */
function read(file: string, count: number) {
  const [header = [], ...rows] = parseCsv(readFileSync(resolve(process.cwd(), file), "utf8"));
  const columns = header.map((h) => h.trim().toLowerCase());
  const found: Record<number, Record<string, string>> = {};

  rows.forEach((cells, i) => {
    if (cells.every((c) => c.trim() === "")) return;
    const row = Object.fromEntries(columns.map((c, at) => [c, (cells[at] ?? "").trim()]));
    const number = Number(row[columns[0]]);
    const fail = (message: string) => {
      throw new Error(`${file}, row ${i + 2}: ${message}`);
    };
    if (!Number.isInteger(number) || number < 1 || number > count) fail(`there is no ${columns[0]} "${row[columns[0]]}"`);
    if (found[number]) fail(`${columns[0]} ${number} is in the file twice`);
    if (!row.name) fail("the name is missing");
    if (row.logo && !existsSync(resolve(process.cwd(), LOGOS, row.logo))) fail(`there is no "${row.logo}" in ${LOGOS}`);
    found[number] = row;
  });
  return found;
}

/** Every seat, with the name of the season ticket holder. */
export function seats() {
  const taken = read("data/seats.csv", STAND.seats);
  return Array.from({ length: STAND.seats }, (_, i) => {
    const number = i + 1;
    const name = taken[number]?.name ?? "";
    return { number, name, free: !name && !STAND.closed.includes(number) };
  });
}

/** Every advertising board, with the business on it. */
export function boards() {
  const sold = read("data/boards.csv", STAND.boards.length);
  return STAND.boards.map((idea, i) => {
    const { name = "", logo = "" } = sold[i + 1] ?? {};
    return { number: i + 1, idea, name, logo: logo && `/images/boards/${logo}` };
  });
}
