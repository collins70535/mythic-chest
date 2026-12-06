// Flip to false when Mythic Chest is ready to take live Stripe orders.
export const COMING_SOON = false

// Facebook / Instagram shop bridge (/shop-checkout). Independent of
// COMING_SOON: when true, the bridge page is reachable and hands buyers
// straight to Stripe, while the website itself can stay in Coming Soon
// mode (no cart drawer, /checkout closed, banner up). Flip together with
// the checkout endpoint's COMING_SOON flag — the bridge cannot complete a
// checkout while the endpoint still returns 503.
// Enabled 2026-11-30 for the Facebook shop checkout-URL test; the shop
// itself stays unpublished and the website stays in Coming Soon mode.
export const SHOP_CHECKOUT_ENABLED = true

// Hall of Fame 2026 shirt ordering is closed. The memorial page stays public.
export const HALL_OF_FAME_CHECKOUT_ENABLED = false

export const COMING_SOON_BANNER =
  "Browse now — first available Dec 5 at the Hometown Christmas Market · Online ordering isn't open yet"
