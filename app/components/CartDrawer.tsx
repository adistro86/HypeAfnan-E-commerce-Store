"use client";

import { useEffect } from "react";
import { useCart } from "../context/CartContext";
import { buildNegotiationUrl } from "../lib/negotiate";
import { trackEvent } from "../lib/analytics";

function WhatsAppIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 32 32" fill="currentColor">
      <path d="M16 0C7.163 0 0 7.163 0 16c0 2.83.737 5.484 2.025 7.794L0 32l8.394-2.004A15.93 15.93 0 0 0 16 32c8.837 0 16-7.163 16-16S24.837 0 16 0zm0 29.333a13.3 13.3 0 0 1-6.789-1.858l-.487-.29-5.012 1.197 1.227-4.887-.318-.503A13.265 13.265 0 0 1 2.667 16C2.667 8.636 8.636 2.667 16 2.667S29.333 8.636 29.333 16 23.364 29.333 16 29.333zm7.288-9.896c-.397-.199-2.35-1.16-2.714-1.293-.365-.132-.63-.199-.896.2-.266.397-1.029 1.293-1.261 1.559-.232.266-.464.3-.861.1-.397-.199-1.677-.618-3.194-1.974-1.18-1.054-1.977-2.356-2.21-2.753-.232-.397-.025-.611.174-.808.179-.177.397-.464.596-.696.199-.232.266-.397.398-.663.132-.265.066-.497-.033-.696-.1-.199-.897-2.163-1.229-2.962-.323-.777-.651-.672-.897-.684-.232-.01-.497-.012-.762-.012-.265 0-.696.1-.1.06 1.294-1.062 1.294.993 0 1.36-.199.365-.397.563-.696.728-.299.166-1.129.44-2.16 1.327-1.323 1.112-2.094 2.793-2.094 2.793z" />
    </svg>
  );
}

export default function CartDrawer() {
  const { items, count, isOpen, closeCart, removeItem, setQty, clear } = useCart();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, closeCart]);

  if (!isOpen) return null;

  const negotiationUrl = buildNegotiationUrl(items);

  return (
    <div className="fixed inset-0 z-200 flex" role="dialog" aria-modal="true" aria-label="Shopping cart">
      <button
        type="button"
        className="absolute inset-0 bg-black/40 border-none cursor-pointer"
        onClick={closeCart}
        aria-label="Close cart"
      />

      <aside className="relative ml-auto h-full w-full max-w-md bg-white shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
        <header className="flex items-center justify-between px-4 py-4 border-b border-gray-100">
          <h2 className="text-[16px] font-semibold text-gray-900 m-0">Your cart ({count})</h2>
          <button
            type="button"
            onClick={closeCart}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-50 text-gray-600 hover:bg-gray-100 border-none cursor-pointer text-[15px]"
            aria-label="Close cart"
          >
            X
          </button>
        </header>

        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="20" r="1" />
              <circle cx="18" cy="20" r="1" />
              <path d="M2 3h2.5l2.2 11.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L21 7H5.2" />
            </svg>
            <p className="text-[15px] font-medium text-gray-900 m-0">Your cart is empty</p>
            <p className="text-[13px] text-gray-500 m-0 leading-relaxed">
              Add products from any page, then negotiate the whole order on WhatsApp.
            </p>
            <button
              type="button"
              onClick={closeCart}
              className="mt-2 px-4 py-2 bg-[#38c172] text-white rounded-lg text-[13px] font-medium border-none cursor-pointer hover:bg-[#20b858]"
            >
              Continue browsing
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-3">
              {items.map((item) => (
                <article key={item.id} className="flex gap-3 border border-gray-100 rounded-xl p-2">
                  {item.coverImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.coverImage}
                      alt=""
                      className="w-18 h-18 rounded-lg object-cover bg-gray-100 shrink-0"
                    />
                  ) : (
                    <div className="w-18 h-18 rounded-lg bg-gray-100 shrink-0" />
                  )}

                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <p className="text-[13px] font-semibold text-gray-900 truncate m-0">{item.title}</p>
                    {item.searchCode && (
                      <p className="text-[11px] text-gray-400 m-0">Code: {item.searchCode}</p>
                    )}
                    <div className="flex items-center gap-2 mt-auto">
                      <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setQty(item.id, item.qty - 1)}
                          className="px-2 py-1 text-[13px] text-gray-600 hover:bg-gray-50 cursor-pointer bg-transparent border-none"
                          aria-label={`Decrease ${item.title}`}
                        >
                          -
                        </button>
                        <span className="text-[13px] w-7 text-center">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => setQty(item.id, item.qty + 1)}
                          className="px-2 py-1 text-[13px] text-gray-600 hover:bg-gray-50 cursor-pointer bg-transparent border-none"
                          aria-label={`Increase ${item.title}`}
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="text-[12px] text-red-500 hover:text-red-700 bg-transparent border-none cursor-pointer ml-auto"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <footer className="border-t border-gray-100 p-4 flex flex-col gap-2">
              <a
                href={negotiationUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent({ name: "negotiate_clicked", itemCount: items.length })}
                className="flex items-center justify-center gap-2 w-full py-3 bg-[#25D366] text-white rounded-xl text-[14px] font-semibold no-underline hover:bg-[#20b858]"
              >
                <WhatsAppIcon />
                Negotiate on WhatsApp
              </a>
              <button
                type="button"
                onClick={clear}
                className="w-full py-2 text-[13px] text-gray-500 hover:text-red-600 bg-transparent border-none cursor-pointer"
              >
                Clear cart
              </button>
              <button
                type="button"
                onClick={closeCart}
                className="w-full py-2 text-[13px] text-gray-700 hover:text-gray-900 bg-transparent border-none cursor-pointer"
              >
                Continue browsing
              </button>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
