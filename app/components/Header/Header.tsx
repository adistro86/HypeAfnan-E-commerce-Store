"use client";

import Image from "next/image";
import type { User } from "@supabase/supabase-js";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useState, useRef, useEffect, useTransition, useCallback, useMemo, Suspense } from "react";
import { CategoryIcon, SearchIcon } from "../Icons";
import CategoryModal from "../CategoryModal";
import { useCart } from "../../context/CartContext";
import { useWishlist } from "../../context/WishlistContext";
import AuthModal from "../AuthModal";
import ProfileModal from "../ProfileModal";
import { createClient } from "../../lib/supabase/client";
import { useAppContext } from "../../context/AppContext";
import type { Product } from "../../types/product";

// Locale codes come from the single source (i18n/routing) — adding a locale
// now only touches routing.ts + a messages file, not this list (audit S8)
import { routing } from "@/i18n/routing";
const LANGUAGE_LABELS: Record<string, string> = {
  en: "English", zh: "简体中文", fr: "Français", it: "Italiano", ja: "日本語",
  es: "Español", de: "Deutsch", ar: "العربية", ru: "русский", pt: "português",
};
const LANGUAGES = routing.locales.map((code) => ({
  code,
  label: LANGUAGE_LABELS[code] || code,
}));

function HeaderContent() {
  const t = useTranslations("header");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const isSearchPage = useMemo(() => (pathname || "").includes("/search"), [pathname]);

  const { showToast } = useAppContext();
  const { count: cartCount, openCart } = useCart();
  const { count: wishlistCount } = useWishlist();
  const supabase = useMemo(() => createClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [openUserMenu, setOpenUserMenu] = useState(false);

  const [openLang, setOpenLang] = useState(false);
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") || searchParams.get("search") || "");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searchLoading, setSearchLoading] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [, startTransition] = useTransition();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  // (avatar upload input + handler removed — see cleanup note near the avatar display)
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Initial session check
    supabase.auth.getUser().then(({ data }) => {
      setUser(data?.user || null);
    });

    // Listen for auth state changes (sign in, sign out, token refresh)
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });

    // Re-check session when user switches back to this tab
    // (needed after clicking email verification link in another tab)
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        supabase.auth.getSession().then(({ data }) => {
          setUser(data?.session?.user || null);
        });
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      authListener.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [supabase]);

  const handleSelectCategory = useCallback((groupName: string, tagId?: number, tagName?: string) => {
    setIsCategoryOpen(false);
    if (groupName === "all") {
      startTransition(() => router.push(`/${locale}`));
      return;
    }
    const params = new URLSearchParams();
    if (tagId) params.set("tagId", String(tagId));
    if (tagName) params.set("tagName", tagName);
    if (groupName) params.set("groupName", groupName);
    startTransition(() => router.push(`/${locale}/search?${params.toString()}`));
  }, [locale, router, startTransition]);

  // Close language dropdown, user menu, and mobile menu when clicking outside
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setOpenLang(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setOpenUserMenu(false);
      }
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(target)) {
        setIsMobileMenuOpen(false);
      }
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setOpenUserMenu(false);
    showToast("Signed out successfully!");
  };

  const switchLanguage = useCallback((code: string) => {
    const currentPath = pathname || `/${locale}`;
    const segments = currentPath.split("/");
    segments[1] = code;
    const newUrl = segments.join("/") + (searchParams.toString() ? `?${searchParams.toString()}` : "");
    setOpenLang(false);
    window.location.href = newUrl;
  }, [pathname, locale, searchParams]);

  const fetchSearchResults = useCallback(async (query: string) => {
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearchLoading(true);
    setSearchOpen(true);
    try {
      const res = await fetch(`/api/products?search=${encodeURIComponent(query)}&limit=6`, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const data = await res.json();
      if (controller.signal.aborted) return;
      setSearchResults(Array.isArray(data.products) ? data.products : []);
      setSearchTotal(typeof data.total === "number" ? data.total : 0);
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      setSearchResults([]);
      setSearchTotal(0);
    } finally {
      if (searchAbortRef.current === controller) {
        setSearchLoading(false);
        searchAbortRef.current = null;
      }
    }
  }, []);

  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    const query = value.trim();
    if (!query) {
      searchAbortRef.current?.abort();
      setSearchResults([]);
      setSearchTotal(0);
      setSearchOpen(false);
      setSearchLoading(false);
      return;
    }
    searchDebounceRef.current = setTimeout(() => fetchSearchResults(query), 250);
  }, [fetchSearchResults]);

  const handleSearchSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    fetchSearchResults(query);
  }, [searchQuery, fetchSearchResults]);

  const handleViewAllResults = useCallback(() => {
    const query = searchQuery.trim();
    setSearchOpen(false);
    setMobileSearchOpen(false);
    const href = query ? `/${locale}/search?q=${encodeURIComponent(query)}` : `/${locale}/search`;
    startTransition(() => router.push(href));
  }, [searchQuery, locale, router, startTransition]);

  const searchResultHref = useCallback((product: Product) => {
    const id = product.id?.startsWith("yupoo_") && product.searchCode
      ? product.searchCode
      : product.goodsId || product.id || product.searchCode || product.goodsCode || "";
    return id ? `/${locale}/product/${encodeURIComponent(id)}` : `#`;
  }, [locale]);

  const renderSearchDropdown = () => (
    <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-xl border border-[#e5e7eb] bg-white shadow-xl">
      {searchLoading && searchResults.length === 0 ? (
        <div className="px-4 py-6 text-center text-[13px] text-gray-500">Searching...</div>
      ) : searchResults.length === 0 ? (
        <div className="px-4 py-6 text-center text-[13px] text-gray-500">No products found</div>
      ) : (
        <div className="py-1">
          {searchResults.map((product, idx) => {
            const cover = product.coverImage || product.imageUrl || product.images?.[0] || "";
            const code = product.searchCode || product.goodsCode || product.goodsId || product.id || "";
            return (
              <Link
                key={code || product.goodsId || product.id || idx}
                href={searchResultHref(product)}
                onClick={() => setSearchOpen(false)}
                className="flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 transition-colors no-underline"
              >
                <div className="w-10 h-10 shrink-0 overflow-hidden rounded-md bg-gray-100 flex items-center justify-center">
                  {cover ? (
                    <Image src={cover} alt="" width={40} height={40} unoptimized className="w-full h-full object-cover" />
                  ) : (
                    <SearchIcon />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-[13px] font-medium text-gray-800">{product.title || product.name || code || "Product"}</p>
                  {code && <p className="m-0 truncate text-[12px] text-gray-400">{code}</p>}
                </div>
              </Link>
            );
          })}
        </div>
      )}
      <button
        type="button"
        onClick={handleViewAllResults}
        className="w-full cursor-pointer border-t border-gray-100 bg-white px-4 py-3 text-center text-[13px] font-semibold text-[#38c172] hover:bg-gray-50"
      >
        View all results{searchTotal > 0 ? ` (${searchTotal})` : ""}
      </button>
    </div>
  );

  const cartButton = (
    <button
      type="button"
      onClick={openCart}
      className="relative flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gray-50 hover:bg-gray-100 border border-gray-200 cursor-pointer text-[#2d3748] shrink-0"
      aria-label="Open cart"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="9" cy="20" r="1" />
        <circle cx="18" cy="20" r="1" />
        <path d="M2 3h2.5l2.2 11.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L21 8H5.2" />
      </svg>
      {cartCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#38c172] text-white text-[10px] font-semibold flex items-center justify-center border-2 border-white">
          {cartCount > 99 ? "99+" : cartCount}
        </span>
      )}
    </button>
  );

  const wishlistButton = (
    <Link
      href={`/${locale}/wishlist`}
      className="relative flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gray-50 hover:bg-gray-100 border border-gray-200 cursor-pointer text-[#2d3748] shrink-0"
      aria-label={`Open wishlist${wishlistCount > 0 ? `, ${wishlistCount} items` : ""}`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21.2l7.7-7.7 1.1-1.1a5.5 5.5 0 0 0 0-7.8z" />
      </svg>
      {wishlistCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-semibold flex items-center justify-center border-2 border-white">
          {wishlistCount > 99 ? "99+" : wishlistCount}
        </span>
      )}
    </Link>
  );

  // If we are on the /search page, render the Szwego Search Header bar
  if (isSearchPage) {
    return (
      <header className="sticky top-0 z-100 w-full bg-white border-b border-[#eaeaea]">
        <div className="w-full max-w-360 mx-auto px-4 sm:px-8 py-4">
          <div className="flex items-center justify-between relative h-12.5 mb-4">
            {/* Close Button */}
            <button
              onClick={() => startTransition(() => router.push(`/${locale}`))}
              className="flex items-center gap-1 text-[15px] text-gray-700 hover:text-gray-900 bg-transparent border-none cursor-pointer p-0 font-normal"
            >
              <span className="text-[18px] leading-none">✕</span>
              <span>Close</span>
            </button>

            {/* Center Brand */}
            <Link
              href={`/${locale}`}
              className="flex items-center gap-2 no-underline absolute left-1/2 -translate-x-1/2 whitespace-nowrap cursor-pointer"
            >
              <Image
                src="/images/hypeafnancircularlogopic.png"
                alt="HypeAfnan Logo"
                width={36}
                height={36}
                className="w-6.5 h-6.5 sm:w-9 sm:h-9 object-cover block rounded-full"
                priority
              />
              <span className="text-[20px] sm:text-[24px] font-extrabold text-[#1f2937] tracking-[-0.5px] leading-none font-sans">
                HypeAfnan.
              </span>
            </Link>

            {/* Right: Wishlist, Cart, Globe Icon & Sign In Button */}
            <div className="flex items-center gap-3">
              {wishlistButton}
              {cartButton}

              <div className="relative" ref={dropdownRef}>
                <button
                  className="flex items-center justify-center bg-transparent border-none cursor-pointer transition-opacity duration-150 ease-in hover:opacity-70"
                  type="button"
                  onClick={() => setOpenLang((v) => !v)}
                >
                  <Image
                    src="/globeicon.png"
                    alt="Language"
                    width={36}
                    height={36}
                    className="w-9 h-9 object-contain"
                  />
                </button>

                {openLang && (
                  <div className="absolute right-0 top-full mt-2 w-50 bg-white border border-[#e5e7eb] rounded-xl shadow-lg overflow-hidden z-50">
                    <ul className="py-2 max-h-90 overflow-y-auto">
                      {LANGUAGES.map(({ code, label }) => (
                        <li key={code}>
                          <button
                            onClick={() => switchLanguage(code)}
                            className={`w-full text-left px-5 py-3 text-[15px] flex items-center justify-between transition-colors duration-100 cursor-pointer border-none bg-transparent ${locale === code
                                ? "text-[#38c172] font-medium"
                                : "text-[#1f2937] hover:bg-[#f9fafb]"
                              }`}
                          >
                            {label}
                            {locale === code && (
                              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                                <path
                                  d="M2 8L6.5 12.5L14 4"
                                  stroke="#38c172"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Sign In Button or User Profile Avatar */}
              {!user ? (
                <button
                  type="button"
                  onClick={() => setIsAuthOpen(true)}
                  className="inline-flex items-center justify-center h-8.5 px-4 bg-[#38c172] text-white text-[14px] font-medium border-none rounded-xl cursor-pointer no-underline leading-none whitespace-nowrap transition-colors duration-150 ease-in hover:bg-[#20b858] shadow-xs"
                >
                  Sign In
                </button>
              ) : (
                <div className="relative" ref={userMenuRef}>
                  <button
                    type="button"
                    onClick={() => setOpenUserMenu((v) => !v)}
                    className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#f3f4f6] hover:bg-[#e5e7eb] flex items-center justify-center cursor-pointer border-none transition-colors overflow-hidden"
                    aria-label="User Profile"
                  >
                    {user.user_metadata?.avatar_url ? (
                      <Image
                        src={user.user_metadata.avatar_url}
                        alt="Avatar"
                        width={40}
                        height={40}
                        className="w-full h-full object-cover rounded-full"
                      />
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="#9ca3af">
                        <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
                      </svg>
                    )}
                  </button>

                  {openUserMenu && (
                    <div className="absolute right-0 top-full mt-2.5 w-65 bg-white border border-[#e5e7eb] rounded-2xl shadow-xl z-50 p-4 animate-in fade-in zoom-in-95 duration-150">
                      {/* Profile Header (Clicking opens ProfileModal) */}
                      <div 
                        onClick={() => {
                          setIsProfileOpen(true);
                          setOpenUserMenu(false);
                        }}
                        className="flex items-center gap-3 cursor-pointer p-1 -m-1 rounded-xl hover:bg-gray-50 transition-colors group"
                        title="Click to edit profile"
                      >
                        <div className="relative w-12 h-12 rounded-full bg-[#f3f4f6] flex items-center justify-center shrink-0 overflow-hidden border border-gray-200">
                          {user.user_metadata?.avatar_url ? (
                            <Image
                              src={user.user_metadata.avatar_url}
                              alt="Avatar"
                              width={48}
                              height={48}
                              className="w-full h-full object-cover rounded-full"
                            />
                          ) : (
                            <svg width="26" height="26" viewBox="0 0 24 24" fill="#9ca3af">
                              <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
                            </svg>
                          )}
                          {/* Hover Overlay */}
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                              <circle cx="12" cy="13" r="4"/>
                            </svg>
                          </div>
                          {/* Avatar upload removed: the base64-into-user_metadata flow was
                              doubly dead (input never triggered) and would break Supabase's
                              ~1KB metadata limit. ProfileModal implements the correct flow
                              (canvas-compress -> Storage -> public URL). */}
                        </div>

                        <div className="flex flex-col overflow-hidden">
                          <span className="text-[15px] font-semibold text-gray-900 truncate">
                            {user.user_metadata?.full_name || user.email?.split('@')[0] || "User"}
                          </span>
                          <span className="text-[12px] text-gray-500 truncate">
                            {user.email}
                          </span>
                        </div>
                      </div>

                      <div className="border-t border-gray-100 my-3" />

                      {/* Sign Out Button */}
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="w-full text-left py-1.5 px-1 text-[15px] font-medium text-gray-700 hover:text-red-600 transition-colors bg-transparent border-none cursor-pointer flex items-center gap-2"
                      >
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Full-width Search Input */}
          <form onSubmit={handleSearchSubmit} className="w-full">
            <div ref={searchBoxRef} className="relative flex items-center w-full">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="What are you looking for?"
                className="w-full pl-11 pr-4 py-3 bg-white border border-[#d1d5db] rounded-lg text-[15px] text-gray-800 placeholder-gray-400 outline-none focus:border-[#9ca3af] transition-all shadow-sm"
              />
              <div className="absolute left-3.5 text-gray-400">
                <SearchIcon />
              </div>
              {searchOpen && (searchQuery.trim() || searchLoading) && renderSearchDropdown()}
            </div>
          </form>
        </div>

        {/* Category Modal Drawer */}
        <CategoryModal
          isOpen={isCategoryOpen}
          onClose={() => setIsCategoryOpen(false)}
          onSelectCategory={handleSelectCategory}
        />
      </header>
    );
  }

  // Standard Store Header View
  return (
    <header className="sticky top-0 z-100 w-full bg-white border-b border-[#eaeaea]">
      <nav className="flex items-center justify-between relative max-w-360 mx-auto px-4 sm:px-8 h-17 sm:h-20">
        {/* Left Section */}
        <div className="flex items-center gap-4 sm:gap-10 flex-1">
          <button
            onClick={() => setIsCategoryOpen(true)}
            className="flex items-center gap-2.5 bg-transparent border-none cursor-pointer py-1.5 px-2 text-[#2d3748] text-[15px] font-normal leading-none whitespace-nowrap transition-opacity duration-150 ease-in hover:opacity-70 touch-manipulation min-w-11 min-h-11 justify-center sm:justify-start"
            type="button"
            id="category-btn"
          >
            <CategoryIcon />
            <span className="hidden sm:inline-block text-[15px] font-normal text-[#2d3748] tracking-[-0.1px]">
              {t("category")}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            className="sm:hidden flex items-center gap-2.5 bg-transparent border-none cursor-pointer py-1.5 px-2 text-[#2d3748] text-[15px] font-normal leading-none whitespace-nowrap transition-opacity duration-150 ease-in hover:opacity-70 touch-manipulation min-w-11 min-h-11 justify-center"
            id="search-btn-mobile"
            aria-label={t("search")}
          >
            <SearchIcon />
          </button>

          <form onSubmit={handleSearchSubmit} className="hidden sm:flex items-center w-full max-w-80">
            <div ref={searchBoxRef} className="relative flex items-center w-full">
              <div className="absolute left-3 text-gray-400 pointer-events-none">
                <SearchIcon />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="What are you looking for?"
                className="w-full pl-10 pr-4 py-2.5 bg-[#f8f8f8] border border-[#e5e7eb] rounded-md text-[14px] text-gray-800 placeholder-gray-500 outline-none focus:border-[#9ca3af] focus:bg-white transition-all"
              />
              {searchOpen && (searchQuery.trim() || searchLoading) && renderSearchDropdown()}
            </div>
          </form>
        </div>

        {/* Center Section - Logo & Brand */}
        <Link
          href={`/${locale}`}
          className="flex items-center gap-2 no-underline absolute left-1/2 -translate-x-1/2 whitespace-nowrap cursor-pointer"
          id="brand-link"
        >
          <Image
            src="/images/hypeafnancircularlogopic.png"
            alt="HypeAfnan Logo"
            width={36}
            height={36}
            className="w-6.5 h-6.5 sm:w-9 sm:h-9 object-cover block rounded-full"
            priority
          />
          <span className="text-[20px] sm:text-[28px] font-extrabold text-[#1f2937] tracking-[-0.5px] leading-none font-sans">
            HypeAfnan
          </span>
        </Link>

        {/* Right Section */}
        <div className="flex items-center gap-3 flex-1 justify-end">
          {/* DESKTOP: Wishlist, Cart, Globe and Sign In */}
          <div className="hidden sm:flex items-center gap-3">
            {wishlistButton}
            {cartButton}

            <div className="relative" ref={dropdownRef}>
              <button
                className="flex items-center justify-center bg-transparent border-none cursor-pointer transition-opacity duration-150 ease-in hover:opacity-70"
                type="button"
                id="language-btn"
                aria-label={t("language")}
                onClick={() => setOpenLang((v) => !v)}
              >
                <Image
                  src="/globeicon.png"
                  alt="Language"
                  width={44}
                  height={44}
                  className="w-11 h-11 object-contain"
                />
              </button>

              {openLang && (
                <div className="absolute right-0 top-full mt-2 w-50 bg-white border border-[#e5e7eb] rounded-xl shadow-lg overflow-hidden z-50">
                  <ul className="py-2 max-h-90 overflow-y-auto">
                    {LANGUAGES.map(({ code, label }) => (
                      <li key={code}>
                        <button
                          onClick={() => switchLanguage(code)}
                          className={`w-full text-left px-5 py-3 text-[15px] flex items-center justify-between transition-colors duration-100 cursor-pointer border-none bg-transparent ${locale === code
                              ? "text-[#38c172] font-medium"
                              : "text-[#1f2937] hover:bg-[#f9fafb]"
                            }`}
                        >
                          {label}
                          {locale === code && (
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                              <path
                                d="M2 8L6.5 12.5L14 4"
                                stroke="#38c172"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Sign In Button or User Avatar on Main Header */}
            {!user ? (
              <button
                type="button"
                onClick={() => setIsAuthOpen(true)}
                className="inline-flex items-center justify-center h-8.5 px-4 bg-[#38c172] text-white text-[14px] font-medium border-none rounded-xl cursor-pointer no-underline leading-none whitespace-nowrap transition-colors duration-150 ease-in hover:bg-[#20b858]"
                id="signin-btn"
              >
                Sign In
              </button>
            ) : (
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setOpenUserMenu((v) => !v)}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#f3f4f6] hover:bg-[#e5e7eb] flex items-center justify-center cursor-pointer border-none transition-colors overflow-hidden"
                  aria-label="User Profile"
                >
                  {user.user_metadata?.avatar_url ? (
                    <Image
                      src={user.user_metadata.avatar_url}
                      alt="Avatar"
                      width={40}
                      height={40}
                      className="w-full h-full object-cover rounded-full"
                    />
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="#9ca3af">
                      <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
                    </svg>
                  )}
                </button>

                {openUserMenu && (
                  <div className="absolute right-0 top-full mt-2.5 w-65 bg-white border border-[#e5e7eb] rounded-2xl shadow-xl z-50 p-4 animate-in fade-in zoom-in-95 duration-150">
                    {/* Profile Header (Clicking opens ProfileModal) */}
                    <div 
                      onClick={() => {
                        setIsProfileOpen(true);
                        setOpenUserMenu(false);
                      }}
                      className="flex items-center gap-3 cursor-pointer p-1 -m-1 rounded-xl hover:bg-gray-50 transition-colors group"
                      title="Click to edit profile"
                    >
                      <div className="relative w-12 h-12 rounded-full bg-[#f3f4f6] flex items-center justify-center shrink-0 overflow-hidden border border-gray-200">
                        {user.user_metadata?.avatar_url ? (
                          <Image
                            src={user.user_metadata.avatar_url}
                            alt="Avatar"
                            width={48}
                            height={48}
                            className="w-full h-full object-cover rounded-full"
                          />
                        ) : (
                          <svg width="26" height="26" viewBox="0 0 24 24" fill="#9ca3af">
                            <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
                          </svg>
                        )}
                        {/* Hover Overlay */}
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                            <circle cx="12" cy="13" r="4"/>
                          </svg>
                        </div>
                      </div>

                      <div className="flex flex-col overflow-hidden">
                        <span className="text-[15px] font-semibold text-gray-900 truncate">
                          {user.user_metadata?.full_name || user.email?.split('@')[0] || "User"}
                        </span>
                        <span className="text-[12px] text-gray-500 truncate">
                          {user.email}
                        </span>
                      </div>
                    </div>

                    <div className="border-t border-gray-100 my-3" />

                    {/* Sign Out Button */}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full text-left py-1.5 px-1 text-[15px] font-medium text-gray-700 hover:text-red-600 transition-colors bg-transparent border-none cursor-pointer flex items-center gap-2"
                    >
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="sm:hidden flex items-center gap-2">
            {wishlistButton}
            {cartButton}
          </div>

          {/* MOBILE: Hamburger Menu */}
          <div className="sm:hidden relative" ref={mobileMenuRef}>
            <button
              onClick={() => setIsMobileMenuOpen((v) => !v)}
              className="flex items-center justify-center p-2 bg-transparent border-none text-[#2d3748] cursor-pointer touch-manipulation min-w-[44px] min-h-[44px]"
              aria-label="Menu"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            </button>
            
            {isMobileMenuOpen && (
              <div className="absolute right-0 top-full mt-2 bg-white border border-[#e5e7eb] rounded-xl shadow-lg z-50 p-3 flex items-center gap-4 animate-in fade-in zoom-in-95 duration-200 min-w-max">
                <div className="relative">
                  <button
                    className="flex items-center justify-center bg-transparent border-none cursor-pointer transition-opacity duration-150 ease-in hover:opacity-70"
                    type="button"
                    onClick={() => setOpenLang((v) => !v)}
                  >
                    <Image src="/globeicon.png" alt="Language" width={36} height={36} className="w-9 h-9 object-contain" />
                  </button>
                  {openLang && (
                    <div className="absolute right-0 top-full mt-2 w-45 bg-white border border-[#e5e7eb] rounded-xl shadow-lg overflow-hidden z-50">
                      <ul className="py-2 max-h-62.5 overflow-y-auto">
                        {LANGUAGES.map(({ code, label }) => (
                          <li key={code}>
                            <button
                              onClick={() => { switchLanguage(code); setIsMobileMenuOpen(false); }}
                              className={`w-full text-left px-4 py-3 text-[14px] flex items-center justify-between cursor-pointer border-none bg-transparent ${locale === code ? "text-[#38c172] font-medium" : "text-[#1f2937] hover:bg-[#f9fafb]"}`}
                            >
                              {label}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
                
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setIsAuthOpen(true);
                  }}
                  className="inline-flex items-center justify-center h-8.5 px-4 bg-[#38c172] text-white text-[14px] font-medium border-none rounded-xl cursor-pointer no-underline leading-none whitespace-nowrap shadow-sm"
                >
                  Sign In
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>

      {mobileSearchOpen && (
        <div className="sm:hidden px-4 pb-3">
          <form onSubmit={handleSearchSubmit} className="w-full">
            <div ref={searchBoxRef} className="relative flex items-center w-full">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="What are you looking for?"
                className="w-full pl-11 pr-4 py-2.5 bg-white border border-[#d1d5db] rounded-lg text-[14px] text-gray-800 placeholder-gray-400 outline-none focus:border-[#9ca3af] transition-all shadow-sm"
              />
              <div className="absolute left-3.5 text-gray-400">
                <SearchIcon />
              </div>
              {searchOpen && (searchQuery.trim() || searchLoading) && renderSearchDropdown()}
            </div>
          </form>
        </div>
      )}

      {/* Category Modal Drawer */}
      <CategoryModal
        isOpen={isCategoryOpen}
        onClose={() => setIsCategoryOpen(false)}
        onSelectCategory={handleSelectCategory}
      />

      {/* Auth Popup Modal */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        locale={locale}
      />

      {/* Profile Modal (Edit Avatar & Name) */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        user={user}
        onUserUpdate={(updatedUser) => setUser(updatedUser)}
      />
    </header>
  );
}

export default function Header() {
  return (
    <Suspense fallback={
      <header className="sticky top-0 z-100 w-full bg-white border-b border-[#eaeaea] h-17 sm:h-20" />
    }>
      <HeaderContent />
    </Suspense>
  );
}
