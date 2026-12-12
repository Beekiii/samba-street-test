// Site-wide settings. Update these in one place.

// Google Workspace alias of the main mailbox.
export const CONTACT_EMAIL = "hello@sambastreet.charity";

export const SITE_NAME = "Samba Street";
export const SITE_DESCRIPTION =
  "Samba Street is a football academy at Nkazimlo Primary School in Khayelitsha, Cape Town: training three times a week, training equipment for every team and tournaments. The season starts in April 2027.";

// ---------- Stichting Samba Street ----------
// Fill these in once the foundation is registered (December 2026).
// Empty values are left off the site, so nothing half-finished shows.
export const FOUNDATION = {
  name: "Stichting Samba Street",
  kvk: "", // Chamber of Commerce (KvK) number, 8 digits
  rsin: "", // RSIN, the foundation's tax number, 9 digits
  iban: "", // For example "NL00 BANK 0123 4567 89"
  address: "", // As registered at the KvK, for example "Street 1, 1234 AB City"
  board: [] as { name: string; role: string }[], // For example { name: "Vince Beekmans", role: "Chair" }
  anbi: false, // true once the Belastingdienst has granted ANBI status
};

// ---------- Donating ----------
// Payment links from the payment provider: one per choice in the donate box.
// "other" is a link where the donor types the amount.
// While a link is empty, that button opens an email instead, so it always works.
export const DONATE_AMOUNTS = [10, 25, 50] as const;
export const DONATE_LINKS: Record<"monthly" | "once", Record<string, string>> = {
  monthly: { 10: "", 25: "", 50: "", other: "" },
  once: { 10: "", 25: "", 50: "", other: "" },
};

// ---------- The start budget ----------
// What has to be there on the first day of training, in euros.
// Leave an amount at null until it's known: the site shows €XX.
export const START_BUDGET: { item: string; amount: number | null }[] = [
  { item: "Football boots", amount: 400 },
  { item: "Balls", amount: 250 },
  { item: "Cones, ladders and bibs", amount: 200 },
  { item: "Two small goals", amount: 200 },
  { item: "Shirts", amount: 450 },
];

// ---------- The monthly budget ----------
// What the season costs per month in 2027, in euros. Shown on the homepage and on Where it goes
// as one bar, split by each cost's share of the total.
export const MONTHLY_BUDGET: { item: string; amount: number; what: string }[] = [
  {
    item: "Head coach",
    amount: 210,
    what: "Trains the under-12s three times a week, for 1.5\u00a0hours after school.",
  },
  {
    item: "Tournaments",
    amount: 90,
    what: "Every two months, with 6 to 8 schools.",
  },
  {
    item: "Food and drinks",
    amount: 100,
    what: "Many kids come to school hungry and get only one meal a day, sometimes\u00a0none.",
  },
];

// ---------- The season ----------
// The training days and the 2027 calendar for public schools (Government Gazette 52178).
// The site works out every planned session from these dates: the squares (a row per
// school term) and the training weeks on the homepage. Squares fill in as sessions are
// added to data/sessions.csv.
export const SEASON = {
  firstSession: "2027-04-13", // a Tuesday, after selection day
  trainingDays: [2, 3, 4], // Tuesday, Wednesday and Thursday (0 is Sunday)
  // The school terms from the first session on: first and last school day for learners.
  terms: [
    { name: "Term 2", from: "2027-04-06", to: "2027-06-25" },
    { name: "Term 3", from: "2027-07-20", to: "2027-09-22" },
    { name: "Term 4", from: "2027-10-05", to: "2027-12-08" },
  ],
  // Public and school holidays from April to December. Only those on training days matter.
  holidays: ["2027-04-26", "2027-04-27", "2027-05-01", "2027-06-16", "2027-08-09", "2027-09-24", "2027-12-16"],
};

// ---------- Tournaments ----------
// One ticket each on the homepage, in order. Use "2027-06" while only the month is known and
// "2027-06-19" once there's a date. Set confirmed to true once the date is final: until then
// the ticket says "Provisional date". Games and results go in data/games.csv.
export const TOURNAMENTS: { date: string; confirmed: boolean }[] = [
  { date: "2027-04-16", confirmed: false },
  { date: "2027-06", confirmed: false },
  { date: "2027-08", confirmed: false },
  { date: "2027-10", confirmed: false },
];

// The schools on board, each with its shirt and collar colour. Leave a name empty until the
// school agrees to be named: its shirt then only shows a number. Places still open (up to
// SCHOOL_PLACES) show as a dotted shirt.
export const SCHOOL_PLACES = 8;
export const SCHOOLS: { name: string; shirt?: string; collar?: string }[] = [
  { name: "Nkazimlo", shirt: "#f5c400", collar: "#004b3b" },
  { name: "" },
  { name: "" },
  { name: "" },
  { name: "" },
  { name: "" },
  { name: "" },
];
