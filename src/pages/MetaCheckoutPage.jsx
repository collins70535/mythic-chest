import { useEffect, useRef } from "react"
import { useNavigate } from "react-router-dom"
import products from "../data/products"
import { useCart } from "../context/useCart"

// Bridge for the Facebook / Instagram shop checkout URL. Meta redirects
// buyers here with the cart in the query string:
//   /shop-checkout?products=CONTENT_ID:QTY,CONTENT_ID:QTY&coupon=CODE
// CONTENT_ID is whatever id the Meta catalog carries for the item; this
// page resolves a numeric site product id or a site slug. Resolved items
// replace the current cart (a shop checkout starts fresh), then the buyer
// lands on the normal /checkout page. The coupon parameter is accepted
// but not auto-applied — buyers can enter a code on the Stripe page
// (promotion codes are enabled on the checkout session).
export default function MetaCheckoutPage() {
  const navigate = useNavigate()
  const { addItem, clearCart, closeCart } = useCart()
  const handled = useRef(false)

  useEffect(() => {
    if (handled.current) {
      return
    }
    handled.current = true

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

    if (resolved.length === 0) {
      navigate("/", { replace: true })
      return
    }

    clearCart()
    resolved.forEach(({ product, quantity }) => addItem(product, quantity))
    closeCart()
    navigate("/checkout", { replace: true })
  }, [addItem, clearCart, closeCart, navigate])

  return (
    <main className="mx-auto max-w-2xl px-5 py-24 text-center">
      <p className="text-sm uppercase tracking-[0.3em] text-amber-300">
        Mythic Chest
      </p>
      <h1 className="mt-4 text-3xl font-black">Taking you to checkout…</h1>
      <p className="mt-3 text-zinc-400">
        Your items from our shop are being added to your cart.
      </p>
    </main>
  )
}
