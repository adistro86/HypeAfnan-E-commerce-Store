// Negotiation-commerce core (owner decision D6): ordering is 100% WhatsApp —
// no payment gateway ever — but the site provides real cart/wishlist flows
// that END in a structured, pre-filled WhatsApp template.
// Centralized here so the single-product CTA and the multi-item cart CTA
// can never drift.

export const WHATSAPP_NUMBER = "923199775990";

/** Lean item shape carried by the cart (localStorage-friendly: no images arrays) */
export interface NegotiationItem {
  id: string;
  title: string;
  searchCode: string;
  qty: number;
}

/**
 * Build the pre-filled WhatsApp negotiation message for a cart of items.
 * Kept compact: WhatsApp messages cap around 4096 characters — items are
 * truncated with an "+N more" line rather than silently cutting mid-message.
 */
export function buildNegotiationMessage(items: NegotiationItem[]): string {
  const MAX_ITEMS = 15;
  const shown = items.slice(0, MAX_ITEMS);
  const lines = shown.map((item, i) => {
    const name = item.title || "Product";
    const code = item.searchCode ? ` (Code: ${item.searchCode})` : "";
    const qty = item.qty > 1 ? ` x${item.qty}` : "";
    return `${i + 1}. ${name}${code}${qty}`;
  });
  const more =
    items.length > MAX_ITEMS ? `\n(+${items.length - MAX_ITEMS} more items)` : "";

  return (
    `Hi! I'm interested in these products from hypeafnan.com:\n` +
    lines.join("\n") +
    more +
    `\nPlease advise on the prices. Thank you!`
  );
}

/** The wa.me deep link that opens the chat with the template pre-filled */
export function buildNegotiationUrl(items: NegotiationItem[]): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    buildNegotiationMessage(items)
  )}`;
}

/** Single-product variant (the existing detail-page CTA, now shared) */
export function buildSingleProductUrl(title: string, searchCode: string, productId: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Hi, I'm interested in this product:\n${title ? `Name: ${title}\n` : ""}` +
      `${searchCode ? `Search Code: ${searchCode}\n` : ""}` +
      `${productId ? `Product ID: ${productId}\n` : ""}` +
      `Please advise on the price.`
  )}`;
}
