import assert from "node:assert/strict"
import test from "node:test"

import handler from "../api/create-checkout-session.js"

function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(name, value) {
      this.headers[name] = value
    },
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }
}

// NOTE: the endpoint COMING_SOON flag was flipped off 2026-11-30 (split
// flip: endpoint + shop bridge live, website still Coming Soon). These
// tests pin the enabled behavior of the Vercel rollback handler.
test("returns 405 for GET now that checkout is enabled", async () => {
  const response = createResponse()

  await handler({ method: "GET", headers: {} }, response)

  assert.equal(response.statusCode, 405)
})

test("rejects an invalid cart with 400 without contacting Stripe", async () => {
  process.env.STRIPE_SECRET_KEY = "sk_test_placeholder"
  const originalFetch = globalThis.fetch
  let called = false
  globalThis.fetch = async () => {
    called = true
    throw new Error("Stripe should not be called")
  }
  const response = createResponse()

  await handler(
    { method: "POST", headers: { host: "example.com" }, body: { items: [{ id: 999, quantity: 1 }] } },
    response,
  )

  globalThis.fetch = originalFetch
  assert.equal(response.statusCode, 400)
  assert.equal(called, false)
})

test("creates a Checkout session for a valid cart and returns its url", async () => {
  process.env.STRIPE_SECRET_KEY = "sk_test_placeholder"
  process.env.PUBLIC_SITE_URL = "https://www.mythicchest.com/"
  process.env.STRIPE_AUTOMATIC_TAX = "false"
  const originalFetch = globalThis.fetch
  let called = false
  globalThis.fetch = async () => {
    called = true
    return {
      ok: true,
      json: async () => ({ id: "cs_test_123", url: "https://checkout.stripe.com/pay/cs_test_123" }),
    }
  }
  const response = createResponse()

  await handler(
    {
      method: "POST",
      headers: { host: "example.com" },
      body: { items: [{ id: 4, quantity: 1 }] },
    },
    response,
  )

  globalThis.fetch = originalFetch
  assert.equal(response.statusCode, 200)
  assert.equal(response.body.url, "https://checkout.stripe.com/pay/cs_test_123")
  assert.equal(called, true)
})
