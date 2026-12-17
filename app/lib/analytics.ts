// Conversion-event stub — Phase 3 wires this to a real analytics provider
// (GA4/Plausible/etc). Until then, events log to the console so the funnel
// shape is already in place and greppable in dev.
// First-class event: "negotiate_clicked" (D6 — the site's conversion moment,
// when the customer takes the cart to WhatsApp).

export type ConversionEvent =
  | { name: "add_to_cart"; productId: string }
  | { name: "remove_from_cart"; productId: string }
  | { name: "add_to_wishlist"; productId: string }
  | { name: "remove_from_wishlist"; productId: string }
  | { name: "move_wishlist_to_cart"; productId: string }
  | { name: "negotiate_clicked"; itemCount: number }
  | { name: "negotiate_single_product"; productId: string };

export function trackEvent(event: ConversionEvent): void {
  if (process.env.NODE_ENV === "development") {
    console.log("[analytics]", event.name, event);
  }
  // Phase 3: forward to the real provider here — single choke point by design.
}
