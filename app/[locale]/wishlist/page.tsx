"use client";

import React, { useCallback } from "react";
import Link from "next/link";
import { useAppContext } from "../../context/AppContext";
import { useCart } from "../../context/CartContext";
import { useWishlist, type WishlistItem } from "../../context/WishlistContext";
import { trackEvent } from "../../lib/analytics";

export default function WishlistPage() {
  const { locale, showToast } = useAppContext();
  const { items, removeItem, clear, mode, limit } = useWishlist();
  const { addItem } = useCart();

  const moveToCart = useCallback(
    (item: WishlistItem) => {
      addItem({
        id: item.id,
        title: item.title,
        searchCode: item.searchCode,
        coverImage: item.coverImage,
      });
      trackEvent({ name: "move_wishlist_to_cart", productId: item.id });
      removeItem(item.id);
      showToast("Moved to cart");
    },
    [addItem, removeItem, showToast]
  );

  const moveAllToCart = useCallback(() => {
    if (items.length === 0) return;
    for (const item of items) {
      addItem({
        id: item.id,
        title: item.title,
        searchCode: item.searchCode,
        coverImage: item.coverImage,
      });
      trackEvent({ name: "move_wishlist_to_cart", productId: item.id });
    }
    clear();
    showToast(`${items.length} item${items.length !== 1 ? "s" : ""} moved to cart`);
  }, [items, addItem, clear, showToast]);

  return (
    <main className="min-h-screen bg-white">
      <div className="w-full max-w-360 mx-auto px-4 sm:px-8 py-8 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <Link
              href={`/${locale}`}
              className="inline-flex items-center gap-1 text-[13px] text-gray-500 hover:text-gray-900 no-underline mb-2"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
              Continue shopping
            </Link>
            <h1 className="flex items-center gap-2.5 text-2xl sm:text-3xl font-bold text-gray-900 m-0">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21.2l7.7-7.7 1.1-1.1a5.5 5.5 0 0 0 0-7.8z" />
              </svg>
              Wishlist
              {items.length > 0 && (
                <span className="text-base font-normal text-gray-400">
                  {items.length} item{items.length !== 1 ? "s" : ""}
                </span>
              )}
            </h1>
            <p className="text-[13px] text-gray-500 mt-2 mb-0">
              Save products here, then move them to your cart when you are ready.
            </p>
          </div>

          {items.length > 0 && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={clear}
                className="text-[13px] text-gray-400 hover:text-red-500 bg-transparent border-none cursor-pointer"
              >
                Clear wishlist
              </button>
              <button
                type="button"
                onClick={moveAllToCart}
                className="px-5 py-2.5 rounded-xl bg-black text-white text-[13px] font-medium hover:bg-gray-800 transition-colors cursor-pointer border-none"
              >
                Add all to cart
              </button>
            </div>
          )}
        </div>

        <div className="mb-6 flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
          <div className="flex items-start gap-3 flex-1">
            <div className="w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center shrink-0 text-gray-500">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 11v5M12 8h.01" />
              </svg>
            </div>
            <div>
              <p className="text-[13px] font-semibold text-gray-800 m-0">
                {mode === "account"
                  ? "Saved to your account"
                  : mode === "offline"
                    ? "Account sync is unavailable"
                    : mode === "loading"
                      ? "Checking your wishlist…"
                      : "Saved on this device"}
              </p>
              <p className="text-[12px] text-gray-500 mt-1 mb-0 leading-relaxed">
                {mode === "account"
                  ? `Your wishlist follows you to any device. You can keep up to ${limit} items, and they stay here until you remove them.`
                  : mode === "offline"
                    ? "We couldn't reach your account right now. You're seeing items saved on this device, and we'll retry the next time you add or remove something."
                    : mode === "loading"
                      ? "We're checking whether you're signed in so we can show the right wishlist."
                      : `Items stay in this browser for 10 days, and you can keep up to ${limit}. Sign in to keep them in your account and see them on every device.`}
              </p>
            </div>
          </div>
          {mode === "guest" && (
            <Link
              href={`/${locale}/signin`}
              className="shrink-0 self-start sm:self-center text-[12px] font-medium text-[#38c172] hover:underline no-underline whitespace-nowrap"
            >
              Sign in to sync →
            </Link>
          )}
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center border border-dashed border-gray-200 rounded-2xl">
            <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mb-4">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21.2l7.7-7.7 1.1-1.1a5.5 5.5 0 0 0 0-7.8z" />
              </svg>
            </div>
            <p className="text-base font-semibold text-gray-800 m-0">Your wishlist is empty</p>
            <p className="text-[13px] text-gray-400 mt-1.5 mb-5">
              Tap the heart on any product to save it here.
            </p>
            <Link
              href={`/${locale}/search`}
              className="px-5 py-2.5 rounded-xl bg-[#38c172] text-white text-[13px] font-medium no-underline hover:bg-[#20b858] transition-colors"
            >
              Browse products
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="group border border-gray-100 rounded-xl overflow-hidden bg-white flex flex-col"
              >
                <Link
                  href={`/${locale}/product/${item.id}`}
                  className="relative w-full aspect-square bg-gray-100 overflow-hidden block"
                >
                  {item.coverImage ? (
                    // eslint-disable-next-line @next/next/no-img-element -- wishlist thumbnails are arbitrary remote URLs
                    <img
                      src={item.coverImage}
                      alt={item.title}
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center text-gray-300 text-3xl">
                      —
                    </span>
                  )}
                </Link>

                <div className="p-3 flex flex-col gap-2 flex-1">
                  <Link
                    href={`/${locale}/product/${item.id}`}
                    className="text-[13px] font-medium text-gray-800 leading-snug line-clamp-2 no-underline hover:text-gray-600"
                    title={item.title}
                  >
                    {item.title}
                  </Link>
                  {item.searchCode && (
                    <p className="text-[11px] text-gray-400 m-0">
                      Code: <span className="font-mono">{item.searchCode}</span>
                    </p>
                  )}

                  <div className="flex items-center gap-2 mt-auto pt-1">
                    <button
                      type="button"
                      onClick={() => moveToCart(item)}
                      className="flex-1 px-2 py-2 rounded-lg bg-black text-white text-[12px] font-medium hover:bg-gray-800 transition-colors cursor-pointer border-none"
                    >
                      Move to cart
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${item.title} from wishlist`}
                      className="w-8 h-8 rounded-lg border border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-200 transition-colors cursor-pointer flex items-center justify-center shrink-0 bg-transparent"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
