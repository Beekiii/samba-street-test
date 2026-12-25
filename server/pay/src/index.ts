// The donate server (a Cloudflare Worker). The donate box and the season tickets on the site post
// their form here; this looks up whether the email already gives, makes a Stripe payment page for
// the chosen amount and sends the donor there. Nothing is stored here: everything is in Stripe.
//
// Secrets (set with `npx wrangler secret put STRIPE_KEY`, never in this repo): STRIPE_KEY, a
// restricted Stripe key. The rest is in wrangler.toml.
import { readOrder, sessionParams, type Kind } from "./order.ts";

interface Env {
  STRIPE_KEY: string;
  SITE: string;
  /** Extra sites allowed to post here, comma-separated (for trying it out locally). */
  ALSO_ALLOWED?: string;
  PRODUCT_ONCE: string;
  PRODUCT_MONTHLY: string;
  PRODUCT_SEAT: string;
  LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "POST") return page(env, "This address only takes donations from the site.", 405);

    // Only forms on our own site, so nobody else can use this to make payment pages.
    const origin = request.headers.get("Origin") ?? "";
    const allowed = [env.SITE, ...(env.ALSO_ALLOWED ?? "").split(",")].map((s) => s.trim()).filter(Boolean);
    if (!allowed.includes(origin)) return page(env, "This address only takes donations from the site.", 403);

    // A few tries a minute per visitor is plenty.
    const ip = request.headers.get("CF-Connecting-IP") ?? "";
    if (env.LIMITER && !(await env.LIMITER.limit({ key: ip })).success)
      return page(env, "That was a lot of tries in a short time. Please wait a minute and try again.", 429);

    const order = readOrder(new URLSearchParams(await request.text()));
    if (typeof order === "string") return page(env, problems[order] ?? "Something in the form isn't right.", 400);

    try {
      const customer = await findCustomer(env, order.email);
      const products: Record<Kind, string> = {
        once: env.PRODUCT_ONCE,
        monthly: env.PRODUCT_MONTHLY,
        seat: env.PRODUCT_SEAT,
      };
      const session = await stripe(env, "POST", "/v1/checkout/sessions", sessionParams(order, { site: env.SITE, products }, customer));
      return Response.redirect(session.url, 303);
    } catch (error) {
      console.error(error);
      return page(env, "The payment page couldn't be opened just now. Please try again in a moment.", 502);
    }
  },
};

const problems: Record<string, string> = {
  amount: "Please choose an amount of at least €1 (€10 for a season ticket).",
  email: "Please fill in your email address, for your receipt.",
  name: "Please fill in a name for your seat, up to 10 letters.",
  seat: "That seat doesn't exist. Please pick one in the stand.",
};

/** The newest Stripe customer with this email, if there is one. */
async function findCustomer(env: Env, email: string): Promise<string | undefined> {
  const found = await stripe(env, "GET", `/v1/customers?${new URLSearchParams({ email, limit: "1" })}`);
  return found.data?.[0]?.id;
}

async function stripe(env: Env, method: string, path: string, body?: Record<string, string>) {
  const response = await fetch(`https://api.stripe.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.STRIPE_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body ? new URLSearchParams(body) : undefined,
  });
  const result: any = await response.json();
  if (!response.ok) throw new Error(`Stripe ${path}: ${result.error?.message ?? response.status}`);
  return result;
}

/** A plain page in the site's colours, with a way back. */
function page(env: Env, message: string, status: number): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Samba Street</title>
<style>body{margin:0;padding:64px 24px;background:#f7f5f0;color:#141414;font:18px/1.5 system-ui,sans-serif}main{max-width:32em;margin:auto}h1{font-size:2rem;font-weight:500;letter-spacing:-.03em;margin:0 0 16px}h1 span{color:#f5c400}a{color:inherit;text-decoration-color:#f5c400;text-decoration-thickness:2px;text-underline-offset:3px}</style></head>
<body><main><h1>Almost<span>.</span></h1><p>${message}</p><p><a href="${env.SITE}/donate/">Back to the donate page</a> · or email <a href="mailto:hello@sambastreet.charity">hello@sambastreet.charity</a></p></main></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
