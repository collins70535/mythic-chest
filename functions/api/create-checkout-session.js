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
// attribute; sku values are the OMS SKUs assigned 2026-11-30
// (sku-map-2026-11-30). Prices are never taken from client input.
//
// OMS inventory integration (DEFAULT OFF — existing behavior is unchanged
// unless every variable below is set):
//   OMS_INVENTORY_ENABLED=true        master switch; must be exactly "true"
//   OMS_API_URL                       base URL of the OMS (no trailing slash)
//   OMS_KEY_INVENTORY_ADMIN           OMS inventory_admin bearer credential
// When enabled, a stock reservation is created in the OMS before the Stripe
// session, the reservation id is carried in the Stripe session metadata and
// attached to the session, and the reservation is released if Stripe session
// creation fails. The storefront availability display uses the separate
// public variable VITE_OMS_PUBLIC_URL.

const COMING_SOON = false

const CATALOG = new Map([
  [4, { name: "Cyborg (Enamel Pin)", priceId: "price_1UfuIG15tKF3x40S30h9DqVf", sku: "MC-ACC-0001" }],
  [5, { name: "Judge Doom (Enamel Pin)", priceId: "price_1UfuIJ15tKF3x40S3RaGzZii", sku: "MC-ACC-0002" }],
  [6, { name: "Smarty Weasel (Enamel Pin)", priceId: "price_1UfuIL15tKF3x40Sll27HzZ1", sku: "MC-ACC-0003" }],
  [7, { name: "Count Dooku (Enamel Pin)", priceId: "price_1UfuIN15tKF3x40S5AZZcKzC", sku: "MC-ACC-0004" }],
  [8, { name: "Jabba the Hutt (Enamel Pin)", priceId: "price_1UfuIQ15tKF3x40S3hzYEOYF", sku: "MC-ACC-0005" }],
  [9, { name: "Lando Calrissian (Enamel Pin)", priceId: "price_1UfuIS15tKF3x40SZNVRmY65", sku: "MC-ACC-0006" }],
  [10, { name: "Leia — Boushh Disguise (Enamel Pin)", priceId: "price_1UfuIU15tKF3x40SAH2kc5f2", sku: "MC-ACC-0007" }],
  [11, { name: "Raven (Enamel Pin)", priceId: "price_1UfuIW15tKF3x40S11ZAOfC5", sku: "MC-ACC-0008" }],
  [12, { name: "Connie Springer", priceId: "price_1UfuIZ15tKF3x40SzRPAK7gv", sku: "MC-FIG-0001" }],
  [13, { name: "Ishida Uryu", priceId: "price_1UfuIb15tKF3x40SZlbdfEXB", sku: "MC-FIG-0002" }],
  [14, { name: "Kon", priceId: "price_1UfuId15tKF3x40SsB0ghKQP", sku: "MC-FIG-0003" }],
  [15, { name: "Piccolo", priceId: "price_1UfuIf15tKF3x40SLu81XP3R", sku: "MC-FIG-0004" }],
  [16, { name: "Jogo", priceId: "price_1UfuIh15tKF3x40S8UHEeUac", sku: "MC-FIG-0005" }],
  [17, { name: "Nobara Kugisaki", priceId: "price_1UheYE15tKF3x40SsZwAuEB9", sku: "MC-FIG-0006" }],
  [18, { name: "Sukuna (Kimono)", priceId: "price_1UfuIm15tKF3x40SV6WfokVr", sku: "MC-FIG-0007" }],
  [19, { name: "Satoru Gojo", priceId: "price_1UheYH15tKF3x40SGRtWbOLL", sku: "MC-FIG-0008" }],
  [20, { name: "Holiday Deadpool", priceId: "price_1UheYJ15tKF3x40SyLVLWIg4", sku: "MC-FIG-0009" }],
  [21, { name: "Holiday She-Hulk (Elf)", priceId: "price_1UfuIs15tKF3x40SsphhH38p", sku: "MC-FIG-0010" }],
  [22, { name: "All Might", priceId: "price_1UfuIv15tKF3x40SPzoWw0qP", sku: "MC-FIG-0011" }],
  [23, { name: "Deku — One for All Quirk", priceId: "price_1UfuIx15tKF3x40SwxiTsQQK", sku: "MC-FIG-0012" }],
  [24, { name: "Todoroki (Full Power)", priceId: "price_1UheYM15tKF3x40StjCpSNKT", sku: "MC-FIG-0013" }],
  [25, { name: "Ace", priceId: "price_1UfuJ115tKF3x40SKAIp61xt", sku: "MC-FIG-0014" }],
  [26, { name: "Armored Luffy (Exclusive)", priceId: "price_1UheYO15tKF3x40S60CkTlJH", sku: "MC-FIG-0015" }],
  [27, { name: "East Blue Sanji", priceId: "price_1UfuJ615tKF3x40S6kFquRAN", sku: "MC-FIG-0016" }],
  [28, { name: "East Blue Zoro", priceId: "price_1UfuJ815tKF3x40S0NJUpYKm", sku: "MC-FIG-0017" }],
  [29, { name: "Chopper (Egghead)", priceId: "price_1UheYQ15tKF3x40SQunznPJn", sku: "MC-FIG-0018" }],
  [30, { name: "Naruto Playing Cards Deck", priceId: "price_1UheYT15tKF3x40SWFRebdj3", sku: "MC-ACC-0009" }],
  [32, { name: "Lucario", priceId: "price_1UheYV15tKF3x40SzZOtz7XM", sku: "MC-FIG-0020" }],
  [33, { name: "Muichiro Tokito — Chase Variant", priceId: "price_1UjBBe15tKF3x40SM7XhCNBE", sku: "MC-FIG-0021" }],
  [34, { name: "Hal Jordan (Armor Suit)", priceId: "price_1UjBBg15tKF3x40SCxD0ezQ5", sku: "MC-FIG-0022" }],
  [35, { name: "Sabo", priceId: "price_1UjBBj15tKF3x40SllFenFtX", sku: "MC-FIG-0023" }],
  [36, { name: "Transformers Galaxy Version 05 — Single Blind Box", priceId: "price_1UjNUF15tKF3x40SjgoDI1DR", sku: "MC-MK-0001" }],
  [37, { name: "Prince Zuko (7 in)", priceId: "price_1UjBBn15tKF3x40SBbPt4Dsd", sku: "MC-FIG-0024" }],
  [38, { name: "Gyomei (5 in)", priceId: "price_1UjBBp15tKF3x40S8AIqQIZK", sku: "MC-FIG-0025" }],
  [39, { name: "Naruto", priceId: "price_1UfuJd15tKF3x40ShXu7NuzF", sku: "MC-FIG-0026" }],
  [40, { name: "Sasuke", priceId: "price_1UfuJf15tKF3x40SkEAvdBvX", sku: "MC-FIG-0027" }],
  [41, { name: "Red Gundam (HG 1/144)", priceId: "price_1UfuJF15tKF3x40Sg1PIslyg", sku: "MC-MK-0002" }],
  [42, { name: "Aile Strike Gundam (RG 1/144)", priceId: "price_1UfuJH15tKF3x40S8ImTUlLr", sku: "MC-MK-0003" }],
  [43, { name: "Zaku Mariner (HG 1/144)", priceId: "price_1UheYX15tKF3x40SEQqd7V8R", sku: "MC-MK-0004" }],
  [44, { name: "Deathstroke (DC Multiverse)", priceId: "price_1UjUM915tKF3x40SXNmjLKxB", sku: "MC-FIG-0028" }],
  [45, { name: "Plastic Man (DC Multiverse)", priceId: "price_1UjUMC15tKF3x40SGNzvUrMW", sku: "MC-FIG-0029" }],
  [46, { name: "Sinestro (DC Multiverse)", priceId: "price_1UjUME15tKF3x40Sk8NyF49q", sku: "MC-FIG-0030" }],
  [47, { name: "Christmas Ornament Ea.", priceId: "price_1UjUMG15tKF3x40S5YTOX0zc", sku: "MC-ACC-0011" }],
  [48, { name: "Christmas Ornament (LA) set", priceId: "price_1UjUMI15tKF3x40SrL5lAT8W", sku: "MC-ACC-0012" }],
  [49, { name: "Christmas Ornament (DB) Set — 7 pc", priceId: "price_1UjUMK15tKF3x40SJqoEvoVL", sku: "MC-ACC-0013" }],
  [50, { name: "Christmas Ornament (DB) Set — 12 pc", priceId: "price_1UjUMN15tKF3x40SHW7CdyrW", sku: "MC-ACC-0014" }],
  [51, { name: "Magnets", priceId: "price_1UjUMP15tKF3x40SPYhIxsNL", sku: "MC-ACC-0010" }],
])

const MAX_CART_LINES = 20
const MAX_QUANTITY = 10
const SHIPPING_AMOUNT = 1200
// Fixed Cleveland, TX sales tax rate for local-meetup orders (8.25%,
// matches the in-person booth rate). Created in the Stripe Dashboard.
const MEETUP_TAX_RATE_ID = "txr_1UjWii15tKF3x40SXVQPCWti"

const OMS_ACTOR = "storefront-checkout"
// Stripe Checkout Sessions must expire at least 30 minutes and at most
// 24 hours in the future.
const STRIPE_MIN_EXPIRY_SECONDS = 30 * 60
const STRIPE_MAX_EXPIRY_SECONDS = 24 * 60 * 60

class InsufficientStockError extends Error {}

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

// Returns the OMS inventory configuration, or null when the integration is
// disabled or incompletely configured (checkout then behaves exactly as it
// did before the integration existed).
export function getInventoryConfig(env) {
  if (env.OMS_INVENTORY_ENABLED !== "true") {
    return null
  }

  const baseUrl = (env.OMS_API_URL || env.OMS_PUBLIC_URL || "").replace(/\/$/, "")
  const adminKey = env.OMS_KEY_INVENTORY_ADMIN || env.OMS_INVENTORY_ADMIN_KEY

  if (!baseUrl || !adminKey) {
    return null
  }

  return { baseUrl, adminKey }
}

function omsHeaders(config) {
  return {
    Authorization: `Bearer ${config.adminKey}`,
    "X-OMS-Actor": OMS_ACTOR,
    "Content-Type": "application/json",
  }
}

function createCheckoutAttemptId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }

  return `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

// Creates a stock reservation for the validated cart. Throws
// InsufficientStockError when the OMS reports the cart cannot be fulfilled;
// any other failure throws a generic Error. On success returns
// { id, expiresAt } with expiresAt as the raw OMS value (may be null).
async function createReservation(config, checkoutAttemptId, items) {
  const response = await fetch(`${config.baseUrl}/inventory/reservations`, {
    method: "POST",
    headers: omsHeaders(config),
    body: JSON.stringify({
      checkout_attempt_id: checkoutAttemptId,
      pool: "ONLINE",
      lines: items.map(({ sku, quantity }) => ({ sku, quantity })),
    }),
  })

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    if (response.status === 409 || /insufficient/i.test(JSON.stringify(data ?? {}))) {
      throw new InsufficientStockError("The OMS reported insufficient stock for this cart.")
    }

    throw new Error(`OMS reservation failed with status ${response.status}.`)
  }

  // The reservation object may be the body itself or nested; the id may be
  // named id or reservation_id. Handle both defensively.
  const reservation =
    data?.reservation && typeof data.reservation === "object" ? data.reservation : data
  const id = reservation?.id ?? reservation?.reservation_id

  if (!id) {
    throw new Error("OMS reservation response did not include a reservation id.")
  }

  return { id: String(id), expiresAt: reservation?.expires_at ?? reservation?.expiresAt ?? null }
}

// Best-effort: links the Stripe Checkout Session to the reservation. A
// failure here must not strand the shopper — the session metadata carries
// the reservation id, so the OMS webhook path can reconcile on its own.
async function attachSessionToReservation(config, reservationId, stripeSessionId) {
  try {
    const response = await fetch(
      `${config.baseUrl}/inventory/reservations/${encodeURIComponent(reservationId)}/attach-session`,
      {
        method: "POST",
        headers: omsHeaders(config),
        body: JSON.stringify({ stripe_checkout_session_id: stripeSessionId }),
      },
    )

    if (!response.ok) {
      console.error("OMS attach-session failed", { status: response.status, reservationId })
    }
  } catch (error) {
    console.error("OMS attach-session request failed", { reservationId, error: error.message })
  }
}

// Best-effort: returns reserved stock when checkout cannot proceed.
async function releaseReservation(config, reservationId, reason) {
  try {
    const response = await fetch(
      `${config.baseUrl}/inventory/reservations/${encodeURIComponent(reservationId)}/release`,
      {
        method: "POST",
        headers: omsHeaders(config),
        body: JSON.stringify({ reason }),
      },
    )

    if (!response.ok) {
      console.error("OMS reservation release failed", { status: response.status, reservationId })
    }
  } catch (error) {
    console.error("OMS reservation release request failed", { reservationId, error: error.message })
  }
}

// Converts an OMS reservation expiry to a Stripe `expires_at` Unix
// timestamp, clamped into the window Stripe accepts (30 min to 24 h out).
// Returns null when the expiry is missing or unparseable, in which case the
// Stripe session is created without an explicit expiry.
export function stripeExpirySeconds(expiresAt) {
  if (!expiresAt) {
    return null
  }

  const expiryMs = Date.parse(expiresAt)

  if (Number.isNaN(expiryMs)) {
    return null
  }

  const nowSeconds = Math.floor(Date.now() / 1000)
  const expirySeconds = Math.floor(expiryMs / 1000)
  const earliest = nowSeconds + STRIPE_MIN_EXPIRY_SECONDS
  const latest = nowSeconds + STRIPE_MAX_EXPIRY_SECONDS

  if (expirySeconds <= earliest) {
    // Give the shopper a small buffer past Stripe's minimum rather than
    // rejecting the session; the OMS still expires the reservation on its
    // own schedule and reconciles a late payment from the session metadata.
    return earliest + 60
  }

  return Math.min(expirySeconds, latest)
}

export function buildStripeParams(items, siteUrl, automaticTax, inventory = null, fulfillment = "shipping") {
  const params = new URLSearchParams()

  params.set("mode", "payment")
  params.set("payment_method_types[0]", "card")
  params.set("submit_type", "pay")
  params.set("success_url", `${siteUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`)
  params.set("cancel_url", `${siteUrl}/checkout`)
  params.set("customer_creation", "always")
  params.set("phone_number_collection[enabled]", "true")
  params.set("allow_promotion_codes", "true")
  const isMeetup = fulfillment === "meetup"

  if (isMeetup) {
    // Local meetup: no shipping address collected, no shipping charge.
    // Tax is the fixed Cleveland, TX rate (8.25% — same as the booth)
    // applied per line below; Stripe automatic tax needs a destination
    // address, which a pickup order never provides.
    params.set("automatic_tax[enabled]", "false")
  } else {
  params.set("shipping_address_collection[allowed_countries][0]", "US")
  params.set("shipping_options[0][shipping_rate_data][type]", "fixed_amount")
  params.set("shipping_options[0][shipping_rate_data][fixed_amount][amount]", String(SHIPPING_AMOUNT))
  params.set("shipping_options[0][shipping_rate_data][fixed_amount][currency]", "usd")
  params.set("shipping_options[0][shipping_rate_data][display_name]", "Standard shipping")
    params.set("automatic_tax[enabled]", automaticTax === "true" ? "true" : "false")
  }

  // The OMS order record derives fulfillment_type from this metadata —
  // LOCAL_PICKUP orders get the pickup status flow (PAID → PICKING →
  // READY_FOR_PICKUP → COMPLETED). Set on every order so meetup and
  // shipped orders are distinguishable at a glance.
  params.set("metadata[fulfillment_type]", isMeetup ? "LOCAL_PICKUP" : "DELIVERY")
  params.set("metadata[fulfillment]", isMeetup ? "Local Pickup" : "Delivery")
  params.set("payment_intent_data[metadata][fulfillment_type]", isMeetup ? "LOCAL_PICKUP" : "DELIVERY")
  params.set("metadata[cart]", items.map(({ id, quantity }) => `${id}:${quantity}`).join(","))

  if (inventory) {
    params.set("metadata[inventory_reservation_id]", inventory.reservationId)
    params.set("metadata[inventory_checkout_attempt_id]", inventory.checkoutAttemptId)

    // SKU lines for the OMS webhook settlement. Stripe metadata values are
    // capped at 500 characters, so the JSON form (sku + quantity only) is
    // used when it fits; the per-line item_N_sku keys are always set and
    // carry the same mapping without a length limit.
    const linesJson = JSON.stringify(items.map(({ sku, quantity }) => ({ sku, quantity })))
    if (linesJson.length <= 500) {
      params.set("metadata[inventory_lines]", linesJson)
    }
    items.forEach((item, index) => {
      if (item.sku) {
        params.set(`metadata[item_${index}_sku]`, item.sku)
      }
    })

    if (inventory.expiresAtSeconds) {
      params.set("expires_at", String(inventory.expiresAtSeconds))
    }
  }

  items.forEach((item, index) => {
    params.set(`line_items[${index}][price]`, item.priceId)
    params.set(`line_items[${index}][quantity]`, String(item.quantity))

    if (isMeetup) {
      params.set(`line_items[${index}][tax_rates][0]`, MEETUP_TAX_RATE_ID)
    }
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
    const fulfillment = body?.fulfillment === "meetup" ? "meetup" : "shipping"
    const siteUrl = getSiteUrl(request, env)

    // OMS inventory integration: reserve stock before Stripe sees the cart.
    // When the integration is not configured this block is skipped entirely
    // and checkout behaves exactly as before.
    const inventoryConfig = getInventoryConfig(env)
    let inventory = null

    if (inventoryConfig) {
      const checkoutAttemptId = createCheckoutAttemptId()
      let reservation

      try {
        reservation = await createReservation(inventoryConfig, checkoutAttemptId, items)
      } catch (error) {
        if (error instanceof InsufficientStockError) {
          return json(
            {
              error:
                "One or more items in your cart are no longer available in the quantity requested. Please review your cart and try again.",
              code: "insufficient_stock",
            },
            409,
          )
        }

        console.error("OMS reservation failed", error)
        return json({ error: "Checkout is temporarily unavailable." }, 502)
      }

      inventory = {
        config: inventoryConfig,
        reservationId: reservation.id,
        checkoutAttemptId,
        expiresAtSeconds: stripeExpirySeconds(reservation.expiresAt),
      }
    }

    let stripeResponse
    let session

    try {
      const stripeHeaders = {
        Authorization: `Basic ${btoa(`${secretKey}:`)}`,
        "Content-Type": "application/x-www-form-urlencoded",
      }

      // The OMS settlement design keys Stripe session idempotency to the
      // checkout attempt, so a retried submission reuses the reservation.
      if (inventory) {
        stripeHeaders["Idempotency-Key"] = inventory.checkoutAttemptId
      }

      stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: stripeHeaders,
        body: buildStripeParams(items, siteUrl, env.STRIPE_AUTOMATIC_TAX, inventory, fulfillment),
      })
      session = await stripeResponse.json()
    } catch (error) {
      // Network-level Stripe failure after a reservation exists: return the
      // reserved stock before surfacing the error.
      if (inventory) {
        await releaseReservation(
          inventory.config,
          inventory.reservationId,
          "stripe_session_creation_failed",
        )
      }

      throw error
    }

    if (!stripeResponse.ok || !session.url) {
      console.error("Stripe Checkout session creation failed", {
        status: stripeResponse.status,
        type: session?.error?.type,
        code: session?.error?.code,
      })

      if (inventory) {
        await releaseReservation(
          inventory.config,
          inventory.reservationId,
          "stripe_session_creation_failed",
        )
      }

      return json({ error: "Stripe could not start checkout. Please try again." }, 502)
    }

    if (inventory && session.id) {
      await attachSessionToReservation(inventory.config, inventory.reservationId, session.id)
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
