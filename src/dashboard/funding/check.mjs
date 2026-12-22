// A last check before anything is saved, so a mistake in the page can't empty the data.

/**
 * What is wrong with the data, or null if it's fine.
 * @param {any} data
 * @returns {string | null}
 */
export function problem(data) {
  const isDate = (d) => d == null || (/^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)));
  if (!Number.isInteger(data?.rev)) return "the version number is missing";
  if (!data.plan?.pays?.length) return "the plan is missing";
  for (const list of ["opening", "contacts", "gifts", "corrections"]) {
    if (!Array.isArray(data[list])) return `the list "${list}" is missing`;
  }
  for (const c of data.contacts) {
    if (!c.id || !["out", 0, 1, 2, 3, 4].includes(c.stage)) return `${c.name || "a shirt"} has no place on the pitch`;
    if (!isDate(c.due) || !isDate(c.since)) return `${c.name || "a shirt"} has a wrong date`;
    if (c.people != null && !Array.isArray(c.people)) return `the people of ${c.name || "a shirt"} are damaged`;
    if (c.log != null && (!Array.isArray(c.log) || c.log.some((t) => !t.date || !isDate(t.date) || !["call", "email", "meeting", "note"].includes(t.kind)))) {
      return `the build-up of ${c.name || "a shirt"} is damaged`;
    }
    if (c.clubs != null && (!Array.isArray(c.clubs) || c.clubs.some((k) => typeof k !== "string"))) return `the clubs of ${c.name || "a shirt"} are damaged`;
    if (c.priority != null && ![1, 2, 3].includes(c.priority)) return `${c.name || "a shirt"} has a wrong priority`;
    if (c.kvk != null && !/^\d{8}$/.test(c.kvk)) return `${c.name || "a shirt"} has a wrong KvK number`;
    if (c.employees != null && !Number.isInteger(c.employees)) return `${c.name || "a shirt"} has a wrong number of people`;
    if (c.noMailing != null && typeof c.noMailing !== "boolean") return `${c.name || "a shirt"} has a wrong mailing indicator`;
    if (!isDate(c.checked)) return `${c.name || "a shirt"} has a wrong date for the KvK data`;
  }
  if (data.sheet != null && !/^[\w-]{20,}$/.test(data.sheet.id ?? "")) return "the link to the sheet is damaged";
  if (data.clubs != null && (!Array.isArray(data.clubs) || data.clubs.some((k) => !k.id || !k.name))) return "the list of clubs is damaged";
  for (const t of data.templates ?? []) {
    if (!t.id || typeof t.body !== "string") return `the email template ${t.name || ""} is incomplete`;
  }
  for (const g of data.gifts) {
    if (!g.id || !(g.amount > 0)) return `the gift of ${g.name || "someone"} has no amount`;
    if (!isDate(g.yes) || !isDate(g.from) || !isDate(g.until)) return `the gift of ${g.name || "someone"} has a wrong date`;
  }
  for (const c of data.corrections) {
    if (!Number.isFinite(c.amount) || !c.date || !isDate(c.date)) return "a correction is incomplete";
  }
  for (const e of data.expenses ?? []) {
    if (!e.id || !e.category || !(e.amount > 0) || !e.date || !isDate(e.date)) return `the payment for ${e.name || "something"} is incomplete`;
  }
  return null;
}
