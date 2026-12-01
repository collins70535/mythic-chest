import assert from "node:assert/strict"
import test from "node:test"

import {
  buildStripeParams,
  getInventoryConfig,
  getValidatedItems,
  onRequest,
  stripeExpirySeconds,
} from "../functions/api/create-checkout-session.js"

const ENV = {
  STRIPE_SECRET_KEY: "sk_test_placeholder",
  PUBLIC_SITE_URL: "https://www.mythicchest.com/",
  STRIPE_AUTOMATIC_TAX: "false",
}

function postRequest(body) {
  return new Request("https://example.com/api/create-checkout-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

// The endpoint COMING_SOON flag was flipped off 2026-11-30 (split flip:
// endpoint + shop bridge live, website still Coming Soon). These tests pin
// the enabled behavior.
test("rejects an invalid cart with 400 without contacting Stripe", async () => {
  const originalFetch = globalThis.fetch
  let called = false
  globalThis.fetch = async () => {
    called = true
    throw new Error("Stripe should not be called")
  }

  const response = await onRequest({ request: postRequest({ items: [] }), env: ENV })

  globalThis.fetch = originalFetch
  assert.equal(response.status, 400)
  assert.equal(called, false)
})

test("returns 405 for GET now that checkout is enabled", async () => {
  const response = await onRequest({
    request: new Request("https://example.com/api/create-checkout-session"),
    env: ENV,
  })

  assert.equal(response.status, 405)
})

test("creates a Stripe session for a valid cart and returns its url", async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ id: "cs_test_123", url: "https://checkout.stripe.com/pay/cs_test_123" }),
  })

  const response = await onRequest({
    request: postRequest({ items: [{ id: 4, quantity: 1 }] }),
    env: ENV,
  })

  globalThis.fetch = originalFetch
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.url, "https://checkout.stripe.com/pay/cs_test_123")
})

test("getValidatedItems rejects unknown catalog ids", () => {
  assert.throws(() => getValidatedItems([{ id: 999, quantity: 1 }]), /invalid item/)
})

test("getValidatedItems rejects out-of-range quantities", () => {
  assert.throws(() => getValidatedItems([{ id: 4, quantity: 0 }]), /invalid item/)
  assert.throws(() => getValidatedItems([{ id: 4, quantity: 11 }]), /invalid item/)
})

test("getValidatedItems rejects empty or oversized carts", () => {
  assert.throws(() => getValidatedItems([]), /empty/)
  assert.throws(
    () => getValidatedItems(Array.from({ length: 21 }, () => ({ id: 4, quantity: 1 }))),
    /too many/,
  )
})

test("buildStripeParams uses the server-side Stripe catalog price, not client input", () => {
  const items = getValidatedItems([{ id: 4, quantity: 2, unitAmount: 1, price: 1 }])
  const params = buildStripeParams(items, "https://www.mythicchest.com", "false")

  // Product id 4 is the Cyborg enamel pin; its Stripe catalog price id
  // comes from the server-side catalog regardless of client-sent amounts.
  assert.equal(params.get("line_items[0][price]"), "price_1UfuIG15tKF3x40S30h9DqVf")
  assert.equal(params.get("line_items[0][price_data][unit_amount]"), null)
  assert.equal(params.get("line_items[0][quantity]"), "2")
  assert.equal(params.get("payment_method_types[0]"), "card")
  assert.equal(params.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]"), "1200")
  assert.equal(params.get("automatic_tax[enabled]"), "false")
  assert.equal(
    params.get("success_url"),
    "https://www.mythicchest.com/checkout/success?session_id={CHECKOUT_SESSION_ID}",
  )
  assert.equal(params.get("cancel_url"), "https://www.mythicchest.com/checkout")
})

test("getInventoryConfig is null unless fully configured", () => {
  assert.equal(getInventoryConfig({}), null)
  assert.equal(getInventoryConfig({ OMS_INVENTORY_ENABLED: "true" }), null)
  assert.equal(
    getInventoryConfig({ OMS_INVENTORY_ENABLED: "true", OMS_API_URL: "https://oms.example.com" }),
    null,
  )
  assert.deepEqual(
    getInventoryConfig({
      OMS_INVENTORY_ENABLED: "true",
      OMS_API_URL: "https://oms.example.com/",
      OMS_KEY_INVENTORY_ADMIN: "secret",
    }),
    { baseUrl: "https://oms.example.com", adminKey: "secret" },
  )
})

test("buildStripeParams carries reservation + SKU metadata when inventory is active", () => {
  const items = getValidatedItems([{ id: 4, quantity: 2 }])
  const params = buildStripeParams(items, "https://www.mythicchest.com", "false", {
    reservationId: "res-123",
    checkoutAttemptId: "attempt-123",
    expiresAtSeconds: 1899999999,
  })

  assert.equal(params.get("metadata[inventory_reservation_id]"), "res-123")
  assert.equal(params.get("metadata[inventory_checkout_attempt_id]"), "attempt-123")
  assert.equal(params.get("metadata[item_0_sku]"), "MC-ACC-0001")
  assert.match(params.get("metadata[inventory_lines]"), /MC-ACC-0001/)
  assert.equal(params.get("expires_at"), "1899999999")
  assert.equal(params.get("line_items[0][price]"), "price_1UfuIG15tKF3x40S30h9DqVf")
})

test("stripeExpirySeconds clamps into Stripe's accepted window", () => {
  assert.equal(stripeExpirySeconds(null), null)
  assert.equal(stripeExpirySeconds("not-a-date"), null)

  const nowSeconds = Math.floor(Date.now() / 1000)
  const farFuture = stripeExpirySeconds(new Date(Date.now() + 72 * 3600 * 1000).toISOString())
  assert.ok(farFuture <= nowSeconds + 24 * 3600)
  assert.ok(farFuture >= nowSeconds + 30 * 60)

  const soon = stripeExpirySeconds(new Date(Date.now() + 35 * 60 * 1000).toISOString())
  assert.ok(soon >= nowSeconds + 30 * 60)
  assert.ok(soon <= nowSeconds + 40 * 60)
})
