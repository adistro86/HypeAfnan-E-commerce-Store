"use client";

// Guest cart (D6 negotiation-commerce, part 1): browser-local, works for
// anonymous visitors, no backend required. Phase 2.5-A part 2 (auth build-out)
// will sync this to a Supabase-backed cart on login — the localStorage shape
// is deliberately lean (NegotiationItem: id/title/searchCode/qty) so the
// server-side upgrade is a straight mapping.

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  useMemo,
} from "react";
import type { Product } from "../types/product";
import type { NegotiationItem } from "../lib/negotiate";
import { trackEvent } from "../lib/analytics";

const STORAGE_KEY = "hypeafnan_cart_v1";

interface CartLine extends NegotiationItem {
  coverImage?: string;
}

interface CartContextValue {
  items: CartLine[];
  count: number;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (product: Product, qty?: number) => void;
  removeItem: (id: string) => void;
  setQty: (id: string, qty: number) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue>({
  items: [],
  count: 0,
  isOpen: false,
  openCart: () => {},
  closeCart: () => {},
  addItem: () => {},
  removeItem: () => {},
  setQty: () => {},
  clear: () => {},
});

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartLine[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  // Hydrated flag: localStorage reads happen AFTER mount only (SSR-safe —
  // server renders an empty cart, the client fills it post-hydration)
  const hydrated = useRef(false);

  // Load once on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        /* eslint-disable react-hooks/set-state-in-effect -- localStorage is
           browser-only, so the cart hydration is inherently post-mount; the
           same sanctioned state-restoration exception as the search page. */
        if (Array.isArray(parsed)) setItems(parsed);
        /* eslint-enable react-hooks/set-state-in-effect */
      }
    } catch {
      // Corrupted storage — start fresh
    }
    hydrated.current = true;
  }, []);

  // Persist on every change (post-hydration only, so the first save isn't
  // an empty list overwriting the real cart before it loads)
  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Quota exceeded (5MB) — cart still works for this session
    }
  }, [items]);

  const addItem = useCallback((product: Product, qty = 1) => {
    const id = product.goodsId || product.id || product.searchCode || "";
    if (!id) return;
    const title = product.title || product.name || "Product";
    const searchCode = product.searchCode || "";
    const coverImage = product.coverImage || undefined;
    trackEvent({ name: "add_to_cart", productId: id });
    setItems((prev) => {
      const existing = prev.find((l) => l.id === id);
      if (existing) {
        return prev.map((l) =>
          l.id === id ? { ...l, qty: Math.min(l.qty + qty, 99) } : l
        );
      }
      return [...prev, { id, title, searchCode, qty, coverImage }];
    });
  }, []);

  const removeItem = useCallback((id: string) => {
    trackEvent({ name: "remove_from_cart", productId: id });
    setItems((prev) => prev.filter((l) => l.id !== id));
  }, []);

  const setQty = useCallback((id: string, qty: number) => {
    const clamped = Math.max(0, Math.min(99, Math.round(qty)));
    setItems((prev) =>
      clamped === 0
        ? prev.filter((l) => l.id !== id)
        : prev.map((l) => (l.id === id ? { ...l, qty: clamped } : l))
    );
  }, []);

  const clear = useCallback(() => setItems([]), []);
  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const count = useMemo(() => items.reduce((n, l) => n + l.qty, 0), [items]);

  const value = useMemo(
    () => ({ items, count, isOpen, openCart, closeCart, addItem, removeItem, setQty, clear }),
    [items, count, isOpen, openCart, closeCart, addItem, removeItem, setQty, clear]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  return useContext(CartContext);
}
