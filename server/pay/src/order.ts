// What a donor chose on the site, checked, and turned into a Stripe Checkout Session.
// No network here, so it can be tested on its own: node --test server/pay/src/order.test.ts

export type Kind = "once" | "monthly" | "seat";

export type Order = {
  kind: Kind;
  /** In cents. */
  cents: number;
  email: string;
  /** Season tickets only. */
  seat?: number;
  name?: string;
};

export type Settings = {
  /** The site the donor comes from and goes back to, without a slash at the end. */
  site: string;
  products: Record<Kind, string>;
};

const MIN = { once: 100, monthly: 100, seat: 1000 };
const MAX = 1_000_000;
const SEATS = 40;
const NAME_LENGTH = 10;

const METHODS: Record<Kind, string[]> = {
  once: ["card", "ideal", "bancontact"],
  monthly: ["card", "ideal", "sepa_debit"],
  seat: ["card", "ideal", "sepa_debit"],
};

/** Reads the form the site sends. Returns an Order, or a short reason why not. */
export function readOrder(form: URLSearchParams): Order | string {
  const kind = form.get("kind") ?? (form.get("freq") === "once" ? "once" : "monthly");
  if (kind !== "once" && kind !== "monthly" && kind !== "seat") return "kind";

  // "other" (donate box) and "own" (season ticket) mean the amount typed in the field "own".
  const choice = form.get("amount") ?? "";
  const euros = choice === "other" || choice === "own" ? form.get("own") ?? "" : choice;
  const amount = Number(euros.replace(",", "."));
  if (!Number.isFinite(amount)) return "amount";
  const cents = Math.round(amount * 100);
  if (cents < MIN[kind] || cents > MAX) return "amount";

  const email = (form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return "email";

  const order: Order = { kind, cents, email };
  if (kind === "seat") {
    const seat = Number(form.get("seat"));
    if (!Number.isInteger(seat) || seat < 1 || seat > SEATS) return "seat";
    const name = (form.get("name") ?? "").trim();
    if (!name || name.length > NAME_LENGTH) return "name";
    Object.assign(order, { seat, name });
  }
  return order;
}

/** Letters, digits, - and _ only, as Stripe wants for client_reference_id. */
export function reference(order: Order): string {
  const name = (order.name ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_");
  return `seat-${order.seat}-${name}`;
}

/** The form fields for POST /v1/checkout/sessions. `customer` is an existing Stripe customer with
 * this email, so all gifts of one person stay together; without one, Stripe makes a new one. */
export function sessionParams(order: Order, settings: Settings, customer?: string): Record<string, string> {
  const { kind, cents } = order;
  const monthly = kind !== "once";
  const p: Record<string, string> = {
    mode: monthly ? "subscription" : "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "eur",
    "line_items[0][price_data][product]": settings.products[kind],
    "line_items[0][price_data][unit_amount]": String(cents),
    success_url: `${settings.site}/donate/thank-you/${kind === "seat" ? "#seat" : ""}`,
    cancel_url: kind === "seat" ? `${settings.site}/#stand` : `${settings.site}/donate/${monthly ? "#monthly" : "#once"}`,
    "metadata[kind]": kind,
    "metadata[amount]": String(cents / 100),
  };
  METHODS[kind].forEach((m, i) => (p[`allowed_payment_method_types[${i}]`] = m));

  if (customer) p.customer = customer;
  else p.customer_email = order.email;

  if (monthly) {
    p["line_items[0][price_data][recurring][interval]"] = "month";
    p["subscription_data[metadata][kind]"] = kind;
    p["custom_text[submit][message]"] =
      kind === "seat"
        ? "Your name goes on your seat within a few days. Pause or stop any time."
        : "Pause or stop any time, in a few clicks.";
  } else {
    p.submit_type = "donate";
    // An invoice for every one-off gift, so it shows in the customer portal too.
    p["invoice_creation[enabled]"] = "true";
    if (!customer) p.customer_creation = "always";
  }

  if (kind === "seat") {
    p.client_reference_id = reference(order);
    p["metadata[seat]"] = String(order.seat);
    p["metadata[name]"] = order.name!;
    p["subscription_data[metadata][seat]"] = String(order.seat);
    p["subscription_data[metadata][name]"] = order.name!;
  }
  return p;
}
