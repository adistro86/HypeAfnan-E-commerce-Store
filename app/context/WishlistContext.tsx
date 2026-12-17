"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { User } from "@supabase/supabase-js";
import type { Product } from "../types/product";
import { createClient } from "../lib/supabase/client";
import { trackEvent } from "../lib/analytics";
import { useAppContext } from "./AppContext";

export const WISHLIST_LIMIT = 50;
const GUEST_TTL_MS = 10 * 24 * 60 * 60 * 1000;
const GUEST_KEY = "hypeafnan_wishlist_guest_v1";
const ACCOUNT_KEY = "hypeafnan_wishlist_account_v1";

export interface WishlistItem {
  id: string;
  title: string;
  searchCode?: string;
  coverImage?: string;
  addedAt?: string;
}

export type WishlistMode = "loading" | "guest" | "account" | "offline";
export type WishlistToggleResult = "added" | "removed" | "limit" | "invalid";

interface AccountCache {
  userId: string;
  items: WishlistItem[];
}

interface WishlistContextValue {
  items: WishlistItem[];
  count: number;
  mode: WishlistMode;
  limit: number;
  addItem: (product: Product) => boolean;
  removeItem: (id: string) => void;
  toggleItem: (product: Product) => WishlistToggleResult;
  hasItem: (id: string) => boolean;
  clear: () => void;
}

const WishlistContext = createContext<WishlistContextValue>({
  items: [],
  count: 0,
  mode: "loading",
  limit: WISHLIST_LIMIT,
  addItem: () => false,
  removeItem: () => {},
  toggleItem: () => "invalid",
  hasItem: () => false,
  clear: () => {},
});

export function wishlistProductId(product: Product | WishlistItem): string {
  if ("goodsId" in product && product.goodsId) return product.goodsId;
  return product.id || product.searchCode || "";
}

function readStorage(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function normalizeItems(raw: unknown, applyTtl: boolean): WishlistItem[] {
  if (!Array.isArray(raw)) return [];
  const now = Date.now();
  const items: WishlistItem[] = [];

  for (const value of raw) {
    if (!value || typeof value !== "object") continue;
    const entry = value as Record<string, unknown>;
    if (typeof entry.id !== "string" || !entry.id) continue;

    const stamp = typeof entry.addedAt === "string" ? entry.addedAt : null;
    const parsed = stamp ? Date.parse(stamp) : NaN;
    if (applyTtl && Number.isFinite(parsed) && now - parsed >= GUEST_TTL_MS) continue;

    items.push({
      id: entry.id,
      title: typeof entry.title === "string" ? entry.title : "Product",
      searchCode: typeof entry.searchCode === "string" ? entry.searchCode : undefined,
      coverImage: typeof entry.coverImage === "string" ? entry.coverImage : undefined,
      addedAt: Number.isFinite(parsed) && stamp ? stamp : new Date().toISOString(),
    });
  }

  return items
    .sort((a, b) => Date.parse(b.addedAt || "") - Date.parse(a.addedAt || ""))
    .slice(0, WISHLIST_LIMIT);
}

function insertItem(items: WishlistItem[], item: WishlistItem): WishlistItem[] {
  if (items.some((entry) => entry.id === item.id)) return items;
  return [item, ...items].slice(0, WISHLIST_LIMIT);
}

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useAppContext();
  const dbEnabled = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  const supabase = useMemo(() => (dbEnabled ? createClient() : null), [dbEnabled]);

  const [guestItems, setGuestItems] = useState<WishlistItem[]>([]);
  const [accountCache, setAccountCache] = useState<AccountCache | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<WishlistMode>(dbEnabled ? "loading" : "guest");
  const hydrated = useRef(false);
  const syncedUser = useRef<string | null>(null);

  const accountItems = useMemo(
    () => (user && accountCache?.userId === user.id ? accountCache.items : []),
    [accountCache, user]
  );
  const isAccountMode = Boolean(user && supabase && (mode === "account" || mode === "loading"));
  const items = isAccountMode ? accountItems : guestItems;

  const setAccountItems = useCallback(
    (updater: (current: WishlistItem[]) => WishlistItem[]) => {
      if (!user) return;
      setAccountCache((prev) => ({
        userId: user.id,
        items: updater(prev?.userId === user.id ? prev.items : []),
      }));
    },
    [user]
  );

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- browser storage is
       browser-only, so hydration is inherently post-mount (same exception as
       the cart / search page). */
    setGuestItems(normalizeItems(readStorage(GUEST_KEY), true));
    const cached = readStorage(ACCOUNT_KEY);
    if (cached && typeof cached === "object") {
      const stored = cached as Partial<AccountCache>;
      if (typeof stored.userId === "string") {
        setAccountCache({
          userId: stored.userId,
          items: normalizeItems(stored.items, false),
        });
      }
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    hydrated.current = true;
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(GUEST_KEY, JSON.stringify(guestItems));
    } catch {
      // Guest wishlist still works in memory when storage is unavailable
    }
  }, [guestItems]);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify(accountCache));
    } catch {
      // Account mirror is only a cache; the server remains the source of truth
    }
  }, [accountCache]);

  useEffect(() => {
    if (!supabase) return undefined;
    supabase.auth.getUser()
      .then(({ data }) => setUser(data.user ?? null))
      .catch(() => setUser(null));
    const { data: authData } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => authData.subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !hydrated.current) return undefined;
    let cancelled = false;

    const sync = async () => {
      if (!user) {
        syncedUser.current = null;
        setMode("guest");
        return;
      }
      if (syncedUser.current === user.id) {
        setMode("account");
        return;
      }

      syncedUser.current = user.id;
      setMode("loading");
      try {
        if (guestItems.length > 0) {
          const { error: mergeError } = await supabase.rpc("merge_wishlist_items", {
            p_items: guestItems,
          });
          if (mergeError) throw mergeError;
        }

        const { data, error: fetchError } = await supabase
          .from("wishlist_items")
          .select("product_id, title, search_code, cover_image, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(WISHLIST_LIMIT);
        if (fetchError) throw fetchError;

        type WishlistRow = {
          product_id: string;
          title: string | null;
          search_code: string | null;
          cover_image: string | null;
          created_at: string;
        };
        const rows = (data ?? []) as WishlistRow[];
        const synced = normalizeItems(
          rows.map((row) => ({
            id: row.product_id,
            title: row.title || "Product",
            searchCode: row.search_code || undefined,
            coverImage: row.cover_image || undefined,
            addedAt: row.created_at,
          })),
          false
        );

        if (cancelled) return;
        setAccountCache({ userId: user.id, items: synced });
        setGuestItems([]);
        setMode("account");
      } catch (error) {
        console.error("Wishlist sync failed", error);
        syncedUser.current = null;
        if (!cancelled) {
          setMode("offline");
          showToast("Wishlist sync unavailable — showing items on this device");
        }
      }
    };

    void sync();
    return () => {
      cancelled = true;
    };
  }, [user, supabase, guestItems, showToast]);

  const makeItem = useCallback((product: Product): WishlistItem | null => {
    const id = wishlistProductId(product);
    if (!id) return null;
    return {
      id,
      title: product.title || product.name || "Product",
      searchCode: product.searchCode || undefined,
      coverImage: product.coverImage || undefined,
      addedAt: new Date().toISOString(),
    };
  }, []);

  const hasItem = useCallback(
    (id: string) => items.some((entry) => entry.id === id),
    [items]
  );

  const addItem = useCallback(
    (product: Product): boolean => {
      const item = makeItem(product);
      if (!item || hasItem(item.id)) return false;
      if (items.length >= WISHLIST_LIMIT) return false;

      trackEvent({ name: "add_to_wishlist", productId: item.id });
      if (isAccountMode && supabase && user) {
        setAccountItems((prev) => insertItem(prev, item));
        void supabase.rpc("merge_wishlist_items", { p_items: [item] }).then(({ error }) => {
          if (error) {
            setAccountItems((prev) => prev.filter((entry) => entry.id !== item.id));
            showToast("Could not save to your account wishlist");
          }
        });
      } else {
        setGuestItems((prev) => insertItem(prev, item));
      }
      return true;
    },
    [makeItem, hasItem, items.length, isAccountMode, supabase, user, setAccountItems, showToast]
  );

  const removeItem = useCallback(
    (id: string) => {
      trackEvent({ name: "remove_from_wishlist", productId: id });
      if (isAccountMode && supabase && user) {
        const existing = accountItems.find((entry) => entry.id === id);
        setAccountItems((prev) => prev.filter((entry) => entry.id !== id));
        void supabase
          .from("wishlist_items")
          .delete()
          .eq("user_id", user.id)
          .eq("product_id", id)
          .then(({ error }) => {
            if (error && existing) {
              setAccountItems((prev) => insertItem(prev, existing));
              showToast("Could not update your account wishlist");
            }
          });
      } else {
        setGuestItems((prev) => prev.filter((entry) => entry.id !== id));
      }
    },
    [isAccountMode, supabase, user, accountItems, setAccountItems, showToast]
  );

  const clear = useCallback(() => {
    if (isAccountMode && supabase && user) {
      const previous = accountItems;
      setAccountItems(() => []);
      void supabase
        .from("wishlist_items")
        .delete()
        .eq("user_id", user.id)
        .then(({ error }) => {
          if (error) {
            setAccountItems(() => previous);
            showToast("Could not clear your account wishlist");
          }
        });
    } else {
      setGuestItems([]);
    }
  }, [isAccountMode, supabase, user, accountItems, setAccountItems, showToast]);

  const toggleItem = useCallback(
    (product: Product): WishlistToggleResult => {
      const item = makeItem(product);
      if (!item) return "invalid";
      if (hasItem(item.id)) {
        removeItem(item.id);
        return "removed";
      }
      return addItem(product) ? "added" : "limit";
    },
    [makeItem, hasItem, removeItem, addItem]
  );

  const count = useMemo(() => items.length, [items]);
  const value = useMemo(
    () => ({ items, count, mode, limit: WISHLIST_LIMIT, addItem, removeItem, toggleItem, hasItem, clear }),
    [items, count, mode, addItem, removeItem, toggleItem, hasItem, clear]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  return useContext(WishlistContext);
}
