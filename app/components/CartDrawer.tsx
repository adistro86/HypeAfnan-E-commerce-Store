"use client";

// The cart drawer (D6 negotiation-commerce): quantity controls + the
// "Negotiate on WhatsApp" action that carries the structured template.
// Born with the audit's a11y findings: Escape closes, role="dialog",
// real buttons (no div-onClick), aria labels.

import React, { useEffect, useRef } from "react";
import { useCart } from "../context/CartContext";
import { buildNegotiationUrl } from "../lib/negotiate";
import { trackEvent } from "../lib/analytics";

export default function CartDrawer() {
  const { items, isOpen, closeCart, removeItem, setQty, clear } = useCart();
  const panelRef = useRef<HTMLDivElement>(null);

  // Escape closes (audit H6 — no modal had keyboard support)
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, closeCart]);

  if (!isOpen) return null;

  const handleNegotiate = () => {
    trackEvent({ name: "negotiate_clicked", itemCount: items.length });
    window.open(buildNegotiationUrl(items), "_blank", "noopener,noreferrer");
  };

  return (
    <div className="fixed inset-0 z-[9999]">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
        onClick={closeCart}
        aria-hidden="true"
      />
      {/* Panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className="absolute right-0 top-0 h-full w-full max-w-92 bg-white shadow-2xl animate-in slide-in-from-right duration-200 flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-900 m-0">
            Cart
            {items.length > 0 && (
              <span className="text-gray-400 font-normal text-sm ml-2">
                {items.length} item{items.length !== 1 ? "s" : ""}
              </span>
            )}
          </h2>
          <button
            onClick={closeCart}
            aria-label="Close cart"
            className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-50 text-gray-600 hover:text-gray-900 transition-colors cursor-pointer"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <p className="text-gray-500 font-medium text-sm">Your cart is empty</p>
              <p className="text-gray-400 text-[13px] mt-1">
                Browse the catalog and add products to negotiate on WhatsApp.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3 p-0 m-0">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex gap-3 items-center border border-gray-100 rounded-xl p-2.5"
                >
                  {item.coverImage ? (
                    <div className="relative w-14 h-14 rounded-lg overflow-hidden bg-gray-50 shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element -- cart thumbnails are
                          arbitrary remote URLs (Szwego/Sanity/CDN mix); the plain img avoids
                          remotePatterns coupling in this drawer */}
                      <img
                        src={item.coverImage}
                        alt={item.title}
                        className="absolute inset-0 w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>
                  ) : (
                    <div className="w-14 h-14 rounded-lg bg-gray-100 shrink-0 flex items-center justify-center text-gray-300 text-xs">
                      —
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate m-0">
                      {item.title}
                    </p>
                    {item.searchCode && (
                      <p className="text-[12px] text-gray-400 m-0">
                        Code: <span className="font-mono">{item.searchCode}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setQty(item.id, item.qty - 1)}
                      aria-label={`Decrease quantity of ${item.title}`}
                      className="w-7 h-7 rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer flex items-center justify-center text-sm"
                    >
                      −
                    </button>
                    <span className="text-sm text-gray-800 font-medium w-6 text-center">
                      {item.qty}
                    </span>
                    <button
                      onClick={() => setQty(item.id, item.qty + 1)}
                      aria-label={`Increase quantity of ${item.title}`}
                      className="w-7 h-7 rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer flex items-center justify-center text-sm"
                    >
                      +
                    </button>
                    <button
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${item.title} from cart`}
                      className="w-7 h-7 rounded-md text-gray-400 hover:text-red-500 transition-colors cursor-pointer flex items-center justify-center"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6" />
                      </svg>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer: the negotiation action */}
        {items.length > 0 && (
          <div className="border-t border-gray-100 px-5 py-4 flex flex-col gap-2.5">
            <button
              onClick={handleNegotiate}
              className="w-full py-3 rounded-xl bg-[#25D366] text-white font-semibold text-sm hover:bg-[#20bd5a] transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.05-.52-.099-.148-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
              </svg>
              Negotiate for {items.length} item{items.length !== 1 ? "s" : ""}
            </button>
            <button
              onClick={clear}
              className="text-[13px] text-gray-400 hover:text-gray-600 transition-colors cursor-pointer self-center"
            >
              Clear cart
            </button>
            <p className="text-[12px] text-gray-400 text-center m-0">
              Prices are negotiated directly on WhatsApp.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
