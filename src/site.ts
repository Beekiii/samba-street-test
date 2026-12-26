// Site-wide settings. Update these in one place.

// Google Workspace alias of the main mailbox.
export const CONTACT_EMAIL = "hello@sambastreet.charity";

export const SITE_NAME = "Samba Street";
export const SITE_DESCRIPTION =
  "Samba Street is a football academy at Nkazimlo Primary School in Khayelitsha, Cape Town: training three times a week, training equipment for every team and tournaments. The season starts in April 2027.";

// ---------- Stichting Samba Street ----------
// Registered in December 2026. Empty fields are left out of the site until they're filled in.
// Empty values are left off the site, so nothing half-finished shows.
export const FOUNDATION = {
  name: "Stichting Samba Street",
  kvk: "42250087", // Chamber of Commerce (KvK) number
  rsin: "870408057", // RSIN, the foundation's tax number
  iban: "NL81 BUNQ 2223 9744 49", // bunq, opened Dec 2026
  address: "", // Left off the site on purpose (the user, 2026-12-22)
  board: [] as { name: string; role: string }[], // Left off the site on purpose (the user, 2026-12-22)
  anbi: false, // true once the Belastingdienst has granted ANBI status
};

// ---------- Donating ----------
// Stripe payment links: one per choice in the donate box, and one per season ticket amount.
// "other" is a link where the donor types the amount (Stripe can't do that monthly: that one
// waits for our own server). While a link is empty, the button opens an email instead, so it
// always works. private/stripe/make-links.py makes them.
// The test site and `npm run dev` use the Stripe sandbox, where only test money exists: the test
// site is built with PAYMENTS=sandbox (a repo variable). Everything else uses the live links.
export const DONATE_AMOUNTS = [10, 25, 50] as const;

type Links = {
  monthly: Record<string, string>;
  once: Record<string, string>;
  /** Season tickets in the stand, per amount a month. */
  seat: Record<string, string>;
  /** Where donors pause, change or stop a monthly gift. */
  portal: string;
  /** Our donate server (server/pay): the donate box and the season tickets post their form there.
   * Empty: they use the payment links above. */
  server: string;
};

const PAYMENT_LINKS: Record<"sandbox" | "live", Links> = {
  sandbox: {
    monthly: {
      10: "https://buy.stripe.com/test_14A7sM3hdf9B3ereQzcV200",
      25: "https://buy.stripe.com/test_6oU5kE7xt5z1cP16k3cV202",
      50: "https://buy.stripe.com/test_28EfZi1950eH5mzdMvcV204",
      other: "",
    },
    once: {
      10: "https://donate.stripe.com/test_7sYeVe0515z18yL6k3cV201",
      25: "https://donate.stripe.com/test_fZu28s7xt1iL16j6k3cV203",
      50: "https://donate.stripe.com/test_4gMcN64lh8Ldg1d8sbcV205",
      other: "https://donate.stripe.com/test_eVq14o9FBe5x6qDfUDcV206",
    },
    seat: {
      10: "https://buy.stripe.com/test_7sYaEY7xt2mPcP1cIrcV207",
      25: "https://buy.stripe.com/test_00wfZieZVgdF2anfUDcV208",
    },
    portal: "https://billing.stripe.com/p/login/test_7sYeVe0515z18yL6k3cV201",
    server: "https://samba-street-pay-test.sambastreet.workers.dev",
  },
  live: {
    monthly: {
      10: "https://buy.stripe.com/8x214oaGf7mWahzgxjawo00",
      25: "https://buy.stripe.com/00w8wQdSrcHgahz6WJawo02",
      50: "https://buy.stripe.com/9B628s3dNfTscpH4OBawo04",
      other: "",
    },
    once: {
      10: "https://donate.stripe.com/eVq9AU8y77mWblD2Gtawo01",
      25: "https://donate.stripe.com/8x23cweWv6iSahz0ylawo03",
      50: "https://donate.stripe.com/eVqdRa7u3fTsdtL4OBawo05",
      other: "https://donate.stripe.com/6oU4gA9Cb0Yy75n94Rawo06",
    },
    seat: {
      10: "https://buy.stripe.com/aFaeVe7u3ePocpH6WJawo07",
      25: "https://buy.stripe.com/cNicN69Cb7mW75na8Vawo08",
    },
    portal: "https://billing.stripe.com/p/login/8x214oaGf7mWahzgxjawo00",
    server: "",
  },
};

const sandbox = import.meta.env?.DEV || import.meta.env?.PAYMENTS === "sandbox";
export const PAYMENTS = PAYMENT_LINKS[sandbox ? "sandbox" : "live"];
export const DONATE_LINKS = { monthly: PAYMENTS.monthly, once: PAYMENTS.once };

// ---------- The stand ----------
// On the homepage: a seat for everyone who gives monthly, and advertising boards for
// businesses. Who has which seat and board is in data/seats.csv and data/boards.csv.
export const STAND = {
  /** In rows of ten, so keep it a multiple of ten. */
  seats: 40,
  /** Seats that can't be picked. */
  closed: [31],
  /** The price of a season ticket in euros a month. People can choose to give more, not less. */
  ticket: 10,
  amounts: [10, 25],
  /** The longest name that fits on a seat. */
  nameLength: 10,
  /** One board each, from left to right. A free board says "Your bakery here". */
  boards: ["bakery", "garage", "café", "name", "shop", "company", "gym"],
  /** In euros, for the whole season. */
  boardPrice: 250,
};

// ---------- The start budget ----------
// What has to be there on the first day of training, in euros.
// Leave an amount at null until it's known: the site shows €XX.
export const START_BUDGET: { item: string; amount: number | null }[] = [
  { item: "Football boots", amount: 1250 },
  { item: "Match shirts", amount: 1000 },
  { item: "Tracksuits", amount: 1900 },
  { item: "Two small goals", amount: 300 },
  { item: "Balls, cones, ladders and bibs", amount: 550 },
];

// ---------- The monthly budget ----------
// What the season costs per month in 2027, in euros. Shown on the homepage
// as one bar, split by each cost's share of the total.
export const MONTHLY_BUDGET: { item: string; amount: number; what: string }[] = [
  {
    item: "Head coach",
    amount: 210,
    what: "Trains the under-\u206012s three times a week, for 1.5\u00a0hours after school.",
  },
  {
    item: "Tournaments",
    amount: 90,
    what: "Every two months, with eight schools.",
  },
  {
    item: "Food and drinks",
    amount: 100,
    what: "Many kids come to school hungry and get only one meal a day.",
  },
];

// ---------- The seasons ----------
// Every school year is a season, with its own programme on the homepage. The last season in
// this list is the current one: add the next season below it and the older ones stay on the
// site to look back at. The site works out every planned session from the dates here: the
// squares and the training weeks. Squares fill in as sessions are added to data/sessions.csv.
export type Season = {
  /** The heading inside the programme. */
  title: string;
  /** The cover photo, from src/assets/site/. */
  cover: string;
  players: number;
  firstSession: string;
  /** 0 is Sunday. */
  trainingDays: number[];
  /** The school terms from the first session on: first and last school day for learners. */
  terms: { name: string; from: string; to: string }[];
  /** Public and school holidays. Only those on training days matter. */
  holidays: string[];
  /** The parts of the sticker album, each with the number of its first sticker. */
  album: { first: number; name: string; text: string }[];
};
export const SEASONS: Season[] = [
  // Season one. The 2027 calendar for public schools is in Government Gazette 52178.
  {
    title: "The season it all starts.",
    cover: "training.jpg",
    players: 20,
    firstSession: "2027-04-13", // a Tuesday, after selection day
    trainingDays: [2, 3, 4], // Tuesday, Wednesday and Thursday
    terms: [
      { name: "Term 2", from: "2027-04-06", to: "2027-06-25" },
      { name: "Term 3", from: "2027-07-20", to: "2027-09-22" },
      { name: "Term 4", from: "2027-10-05", to: "2027-12-08" },
    ],
    holidays: ["2027-04-26", "2027-04-27", "2027-05-01", "2027-06-16", "2027-08-09", "2027-09-24", "2027-12-16"],
    album: [
      { first: 1, name: "April", text: "The New Wave" },
      { first: 11, name: "April – June", text: "The first whistle" },
      { first: 21, name: "July – September", text: "The second half" },
      { first: 26, name: "October – December", text: "The final whistle" },
    ],
  },
];

// ---------- Tournaments ----------
// One ticket each on the homepage, in order (only those of the current season). Use "2027-06" while only the month is known and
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
  { name: "Kuyasa", shirt: "#00553f", collar: "#f5c400" },
  { name: "Luleka", shirt: "#62b1dc", collar: "#ffffff" },
  { name: "Masiphumelele", shirt: "#c63a2f", collar: "#ffffff" },
  { name: "Nomsa Mapongwana", shirt: "#16944f", collar: "#ffd633" },
  { name: "Sivuyiseni", shirt: "#1f3763", collar: "#ffffff" },
  { name: "Impendulo", shirt: "#6f4327", collar: "#ffd633" },
];
