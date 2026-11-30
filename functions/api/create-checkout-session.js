// Cloudflare Pages Function version of the Vercel serverless handler in
// api/create-checkout-session.js. Validation, catalog, and Stripe calls are
// identical; only the request/response plumbing differs (Fetch API instead
// of Vercel's (request, response) signature, env instead of process.env).
// The api/ original is kept as the Vercel rollback copy.
//
// Catalog rebuilt 2026-11-30: keys are the numeric product ids from
// src/data/products.js; priceId values are the Stripe catalog prices from
// the 2026-11-25 Stripe catalog mirror (stripe-catalog-mapping.json), so
// completed sales carry catalog line items the count-sync job can
// attribute. Prices are never taken from client input.

const COMING_SOON = true

const CATALOG = new Map([
  [4, { name: "Cyborg (Enamel Pin)", priceId: "price_1UfuIG15tKF3x40S30h9DqVf" }],
  [5, { name: "Judge Doom (Enamel Pin)", priceId: "price_1UfuIJ15tKF3x40S3RaGzZii" }],
  [6, { name: "Smarty Weasel (Enamel Pin)", priceId: "price_1UfuIL15tKF3x40Sll27HzZ1" }],
  [7, { name: "Count Dooku (Enamel Pin)", priceId: "price_1UfuIN15tKF3x40S5AZZcKzC" }],
  [8, { name: "Jabba the Hutt (Enamel Pin)", priceId: "price_1UfuIQ15tKF3x40S3hzYEOYF" }],
  [9, { name: "Lando Calrissian (Enamel Pin)", priceId: "price_1UfuIS15tKF3x40SZNVRmY65" }],
  [10, { name: "Leia — Boushh Disguise (Enamel Pin)", priceId: "price_1UfuIU15tKF3x40SAH2kc5f2" }],
  [11, { name: "Raven (Enamel Pin)", priceId: "price_1UfuIW15tKF3x40S11ZAOfC5" }],
  [12, { name: "Connie Springer", priceId: "price_1UfuIZ15tKF3x40SzRPAK7gv" }],
  [13, { name: "Ishida Uryu", priceId: "price_1UfuIb15tKF3x40SZlbdfEXB" }],
  [14, { name: "Kon", priceId: "price_1UfuId15tKF3x40SsB0ghKQP" }],
  [15, { name: "Piccolo", priceId: "price_1UfuIf15tKF3x40SLu81XP3R" }],
  [16, { name: "Jogo", priceId: "price_1UfuIh15tKF3x40S8UHEeUac" }],
  [17, { name: "Nobara Kugisaki", priceId: "price_1UfuIk15tKF3x40SdrDkGure" }],
  [18, { name: "Sukuna (Kimono)", priceId: "price_1UfuIm15tKF3x40SV6WfokVr" }],
  [19, { name: "Satoru Gojo", priceId: "price_1UfuIo15tKF3x40SDEyCFRMq" }],
  [20, { name: "Holiday Deadpool", priceId: "price_1UfuIq15tKF3x40SUdeDd0qB" }],
  [21, { name: "Holiday She-Hulk (Elf)", priceId: "price_1UfuIs15tKF3x40SsphhH38p" }],
  [22, { name: "All Might", priceId: "price_1UfuIv15tKF3x40SPzoWw0qP" }],
  [23, { name: "Deku — One for All Quirk", priceId: "price_1UfuIx15tKF3x40SwxiTsQQK" }],
  [24, { name: "Todoroki (Full Power)", priceId: "price_1UfuIz15tKF3x40SxSFdBAES" }],
  [25, { name: "Ace", priceId: "price_1UfuJ115tKF3x40SKAIp61xt" }],
  [26, { name: "Armored Luffy (Exclusive)", priceId: "price_1UfuJ415tKF3x40SZDTtQQvy" }],
  [27, { name: "East Blue Sanji", priceId: "price_1UfuJ615tKF3x40S6kFquRAN" }],
  [28, { name: "East Blue Zoro", priceId: "price_1UfuJ815tKF3x40S0NJUpYKm" }],
  [29, { name: "Chopper (Egghead)", priceId: "price_1UfuJA15tKF3x40SkXaOtzlF" }],
  [30, { name: "Naruto Playing Cards Deck", priceId: "price_1UfuJD15tKF3x40Sebrsb0Ha" }],
  [31, { name: "Pikachu (Waving)", priceId: "price_1UfuJL15tKF3x40SoxeWCARy" }],
  [32, { name: "Lucario", priceId: "price_1UfuJO15tKF3x40S7AGnQR0f" }],
  [33, { name: "Muichiro Tokito — Chase Variant", priceId: "price_1UfuJQ15tKF3x40S2zs2gZfC" }],
  [34, { name: "Hal Jordan (Armor Suit)", priceId: "price_1UfuJS15tKF3x40SmnHlJ8zH" }],
  [35, { name: "Sabo", priceId: "price_1UfuJU15tKF3x40Sf5uKKEBu" }],
  [36, { name: "Transformers Galaxy Version 05 — Single Blind Box", priceId: "price_1UfuJW15tKF3x40SWr1GbXrd" }],
  [37, { name: "Prince Zuko (7 in)", priceId: "price_1UfuJY15tKF3x40Sza8wYHEG" }],
  [38, { name: "Gyomei (5 in)", priceId: "price_1UfuJb15tKF3x40St8eAGbjp" }],
  [39, { name: "Naruto", priceId: "price_1UfuJd15tKF3x40ShXu7NuzF" }],
  [40, { name: "Sasuke", priceId: "price_1UfuJf15tKF3x40SkEAvdBvX" }],
  [41, { name: "Red Gundam (HG 1/144)", priceId: "price_1UfuJF15tKF3x40Sg1PIslyg" }],
  [42, { name: "Aile Strike Gundam (RG 1/144)", priceId: "price_1UfuJH15tKF3x40S8ImTUlLr" }],
  [43, { name: "Zaku Mariner (HG 1/144)", priceId: "price_1UfuJJ15tKF3x40Sc9SUFO4P" }],
])

const MAX_CART_LINES = 20
const MAX_QUANTITY = 10
const SHIPPING_AMOUNT = 1200

function json(body, status) {
  return Response.json(body, { status })
}

async function getBody(request) {
  const text = await request.text()

  if (!text) {
    return {}
  }

  return JSON.parse(text)
}

export function getValidatedItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > MAX_CART_LINES) {
    throw new Error("Your cart is empty or contains too many items.")
  }

  return rawItems.map((item) => {
    const id = Number(item?.id)
    const quantity = Number(item?.quantity)
    const product = CATALOG.get(id)

    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      throw new Error("Your cart contains an invalid item or quantity.")
    }

    return { id, quantity, ...product }
  })
}

function getSiteUrl(request, env) {
  if (env.PUBLIC_SITE_URL) {
    return env.PUBLIC_SITE_URL.replace(/\/$/, "")
  }

  const protocol = request.headers.get("x-forwarded-proto") || "https"
  const host = request.headers.get("x-forwarded-host") || new URL(request.url).host

  if (!host) {
    throw new Error("The website URL is not configured.")
  }

  return `${protocol}://${host}`
}

export function buildStripeParams(items, siteUrl, automaticTax) {
  const params = new URLSearchParams()

  params.set("mode", "payment")
  params.set("payment_method_types[0]", "card")
  params.set("submit_type", "pay")
  params.set("success_url", `${siteUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`)
  params.set("cancel_url", `${siteUrl}/checkout`)
  params.set("customer_creation", "always")
  params.set("phone_number_collection[enabled]", "true")
  params.set("allow_promotion_codes", "true")
  params.set("shipping_address_collection[allowed_countries][0]", "US")
  params.set("shipping_options[0][shipping_rate_data][type]", "fixed_amount")
  params.set("shipping_options[0][shipping_rate_data][fixed_amount][amount]", String(SHIPPING_AMOUNT))
  params.set("shipping_options[0][shipping_rate_data][fixed_amount][currency]", "usd")
  params.set("shipping_options[0][shipping_rate_data][display_name]", "Standard shipping")
  params.set("automatic_tax[enabled]", automaticTax === "true" ? "true" : "false")
  params.set("metadata[cart]", items.map(({ id, quantity }) => `${id}:${quantity}`).join(","))

  items.forEach((item, index) => {
    params.set(`line_items[${index}][price]`, item.priceId)
    params.set(`line_items[${index}][quantity]`, String(item.quantity))
  })

  return params
}

export async function onRequest({ request, env }) {
  if (COMING_SOON) {
    return json(
      { error: "Coming Soon - browsing only. Orders and checkout are not live yet." },
      503,
    )
  }

  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed." }), {
      status: 405,
      headers: { Allow: "POST", "Content-Type": "application/json" },
    })
  }

  const secretKey = env.STRIPE_SECRET_KEY

  if (!secretKey) {
    return json({ error: "Checkout is not configured yet." }, 503)
  }

  try {
    const body = await getBody(request)
    const items = getValidatedItems(body.items)
    const siteUrl = getSiteUrl(request, env)
    const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${secretKey}:`)}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: buildStripeParams(items, siteUrl, env.STRIPE_AUTOMATIC_TAX),
    })
    const session = await stripeResponse.json()

    if (!stripeResponse.ok || !session.url) {
      console.error("Stripe Checkout session creation failed", {
        status: stripeResponse.status,
        type: session?.error?.type,
        code: session?.error?.code,
      })
      return json({ error: "Stripe could not start checkout. Please try again." }, 502)
    }

    return json({ url: session.url }, 200)
  } catch (error) {
    const isCartError = error instanceof SyntaxError || /cart|item|quantity/i.test(error.message)

    if (!isCartError) {
      console.error("Checkout initialization failed", error)
    }

    return json(
      { error: isCartError ? "Please review your cart and try again." : "Checkout is temporarily unavailable." },
      isCartError ? 400 : 500,
    )
  }
}
