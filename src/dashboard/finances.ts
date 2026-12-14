// Reads the transactions in a CSV file, for the "raised" counter on the website (see transparency.ts).
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  INCOME_CATEGORIES,
  SPENDING_CATEGORIES,
  DATA_FILE,
  CURRENCY,
  LOCALE,
} from "./config";

export type Transaction = {
  row: number; // row number in the sheet or CSV, for error messages
  date: string; // YYYY-MM-DD
  type: "in" | "out";
  amount: number;
  category: string;
  description: string;
};

export type Problem = { row: number; message: string };

// ---------- CSV parsing ----------

// Splits CSV text into rows of fields. Handles quoted fields ("a, b"),
// escaped quotes ("") and both comma and semicolon separators
// (Excel uses semicolons in many European settings).
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const sep =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === sep) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

// Accepts 1234.50, 1234,50, 1.234,50, 1,234.50 and an optional € sign.
function parseAmount(raw: string): number | null {
  let s = raw.replace(/[€\s]/g, "");
  if (!s) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastComma > lastDot) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else {
    s = s.replace(/,/g, "");
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

// Accepts 2026-10-24, 24-10-2026 and 24/10/2026. Returns YYYY-MM-DD.
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) {
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else {
    return null;
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

function findCategory(raw: string, list: string[]): string | null {
  const wanted = raw.trim().toLowerCase();
  return list.find((c) => c.toLowerCase() === wanted) ?? null;
}

// ---------- Loading ----------

export async function loadFinances(file = DATA_FILE) {
  const transactions: Transaction[] = [];
  const problems: Problem[] = [];
  let error: string | null = null;

  let rows: string[][] = [];
  try {
    const path = resolve(process.cwd(), file);
    if (!existsSync(path)) throw new Error(`File not found: ${file}`);
    rows = parseCsv(readFileSync(path, "utf8"));
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
    return { transactions, problems, error };
  }

  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const needed = ["date", "type", "amount", "category", "description"];
  const missing = needed.filter((n) => col(n) === -1);
  if (missing.length) {
    error = `Missing column(s) in the first row: ${missing.join(", ")}`;
    return { transactions, problems, error };
  }

  rows.slice(1).forEach((cells, i) => {
    const row = i + 2;
    if (cells.every((c) => c.trim() === "")) return; // skip blank lines
    if ((cells[col("amount")] ?? "").trim() === "") return; // not filled in yet
    const get = (name: string) => (cells[col(name)] ?? "").trim();

    const date = parseDate(get("date"));
    const typeRaw = get("type").toLowerCase();
    const type = typeRaw === "in" || typeRaw === "out" ? typeRaw : null;
    const amount = parseAmount(get("amount"));
    const list = type === "in" ? INCOME_CATEGORIES : SPENDING_CATEGORIES;
    const category = type ? findCategory(get("category"), list) : null;

    const errors: string[] = [];
    if (!date) errors.push(`date "${get("date")}" is not a valid date (use 2026-10-24)`);
    if (!type) errors.push(`type "${get("type")}" should be "in" or "out"`);
    if (amount === null) errors.push(`amount "${get("amount")}" is not a number`);
    else if (amount <= 0) errors.push(`amount should be more than 0 (use type "out" for spending)`);
    if (type && !category)
      errors.push(`category "${get("category")}" is not one of: ${list.join(", ")}`);

    if (errors.length) {
      problems.push({ row, message: errors.join("; ") });
      return;
    }
    transactions.push({
      row,
      date: date!,
      type: type!,
      amount: amount!,
      category: category!,
      description: get("description"),
    });
  });

  transactions.sort((a, b) => a.date.localeCompare(b.date) || a.row - b.row);
  return { transactions, problems, error };
}

// ---------- Numbers ----------

export function totals(list: Transaction[]) {
  const moneyIn = sum(list.filter((t) => t.type === "in"));
  const moneyOut = sum(list.filter((t) => t.type === "out"));
  return {
    moneyIn,
    moneyOut,
    balance: moneyIn - moneyOut,
    donations: list.filter((t) => t.type === "in" && t.category === INCOME_CATEGORIES[0]).length,
  };
}

function sum(list: Transaction[]) {
  return Math.round(list.reduce((n, t) => n + t.amount, 0) * 100) / 100;
}

// ---------- Formatting ----------

export function money(n: number, cents = false) {
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: CURRENCY,
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  }).format(n);
}

export function monthLabel(key: string, withYear = false) {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(LOCALE, {
    month: withYear ? "long" : "short",
    year: withYear ? "numeric" : undefined,
    timeZone: "UTC",
  });
}
