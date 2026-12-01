import { useMemo, useState } from "react"
import { Navigate } from "react-router-dom"
import products from "../data/products"

// Bridge for the Facebook / Instagram shop checkout URL. Meta redirects
// buyers here with the cart in the query string:
//   /shop-checkout?products=CONTENT_ID:QUANTITY,CONTENT_ID:QUANTITY&coupon=CODE
// CONTENT_ID is whatever id the Meta catalog carries for the item; this
// page resolves a numeric site product id or a site slug.
//
// Unlike the website's own /checkout (which stays behind the COMING_SOON
// gate), this page is gated by SHOP_CHECKOUT_ENABLED and is deliberately
// self-contained: it shows the resolved items and the all-sales-final
// notice, then hands the buyer straight to Stripe via the checkout
// endpoint — no site cart involved, so the website can stay in Coming
// Soon mode while the shop bridge is live. The coupon parameter is
// accepted but not auto-applied — buyers can enter a code on the Stripe
// page (promotion codes are enabled on the checkout session). Prices
// shown here are display-only; the endpoint re-prices every line from
// the server-side Stripe catalog.

const SHIPPING_FLAT = 12

function resolveItems() {
  const raw = new URLSearchParams(window.location.search).get("products") || ""
  const resolved = []

  for (const pair of raw.split(",")) {
    const [ref, qtyRaw] = pair.split(":").map((part) => part?.trim())
    if (!ref) {
      continue
    }

    const product = /^\d+$/.test(ref)
      ? products.find((entry) => entry.id === Number(ref))
      : products.find((entry) => entry.slug === ref)

    if (!product) {
      continue
    }

    const quantity = Math.min(10, Math.max(1, Math.floor(Number(qtyRaw)) || 1))
    resolved.push({ product, quantity })
  }

  return resolved
}

function unitPrice(product) {
  return Number(String(product.price).replace(/[^0-9.]/g, "")) || 0
}

export default function MetaCheckoutPage() {
  const items = useMemo(resolveItems, [])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")

  if (items.length === 0) {
    return <Navigate to="/" replace />
  }

  const subtotal = items.reduce(
    (sum, { product, quantity }) => sum + unitPrice(product) * quantity,
    0,
  )

  async function continueToStripe() {
    setSubmitting(true)
    setError("")

    try {
      const response = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map(({ product, quantity }) => ({ id: product.id, quantity })),
        }),
      })
      const result = await response.json()

      if (!response.ok || !result.url) {
        throw new Error(result.error || "Checkout could not be started.")
      }

      window.location.assign(result.url)
    } catch (checkoutError) {
      setError(checkoutError.message || "Checkout could not be started.")
      setSubmitting(false)
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-5 py-16 md:py-24">
      <p className="text-center text-sm uppercase tracking-[0.3em] text-amber-300">
        Mythic Chest
      </p>
      <h1 className="mt-4 text-center text-3xl font-black">Your shop checkout</h1>
      <p className="mt-3 text-center text-zinc-400">
        These are the items from your Facebook / Instagram shop order. Review
        them here — you&apos;ll finish payment on Stripe&apos;s secure checkout
        page.
      </p>

      <section className="mt-10 rounded-3xl border border-white/10 bg-white/5 px-6 py-6">
        <ul className="divide-y divide-white/10">
          {items.map(({ product, quantity }) => (
            <li key={product.id} className="flex items-center gap-4 py-4">
              <img
                src={product.image}
                alt={product.name}
                className="h-16 w-16 rounded-xl object-contain bg-black/40"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{product.name}</p>
                <p className="text-sm text-zinc-400">Qty {quantity}</p>
              </div>
              <p className="font-semibold">
                ${(unitPrice(product) * quantity).toFixed(2)}
              </p>
            </li>
          ))}
        </ul>

        <dl className="mt-4 space-y-2 border-t border-white/10 pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-zinc-400">Subtotal</dt>
            <dd>${subtotal.toFixed(2)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-400">Shipping</dt>
            <dd>${SHIPPING_FLAT.toFixed(2)}</dd>
          </div>
          <div className="flex justify-between text-base font-bold">
            <dt>Total before tax</dt>
            <dd>${(subtotal + SHIPPING_FLAT).toFixed(2)}</dd>
          </div>
          <p className="text-xs text-zinc-500">
            Tax is calculated on the Stripe page based on your shipping address.
          </p>
        </dl>

        <p className="mt-5 rounded-xl border border-amber-300/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          <strong>All sales are final.</strong> No returns, refunds, or
          exchanges — please review your items before completing your purchase.
        </p>

        {error && (
          <p className="mt-4 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={continueToStripe}
          disabled={submitting}
          className="mt-6 w-full rounded-xl bg-blue-500 px-6 py-3 font-semibold transition hover:bg-blue-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Taking you to Stripe…" : "Continue to secure checkout"}
        </button>
      </section>
    </main>
  )
}
