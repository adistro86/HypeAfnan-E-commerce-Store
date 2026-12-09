"use client";

import React, { useState, useEffect, useCallback, useRef, Suspense } from "react";
import FilterBar from "./FilterBar";
import ProductGrid from "./ProductGrid";
import type { Product } from "./ProductGrid";

import { useSearchParams } from "next/navigation";

const PAGE_LIMIT = 300;

interface HomeClientProps {
  initialProducts: Product[];
  initialTotal: number;
}

// Isolated so useSearchParams()'s CSR bailout only skips THIS subtree during prerender —
// the server-rendered product grid stays in the static HTML for SEO.
function SearchParamSync({ onSearch }: { onSearch: (q: string) => void }) {
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";

  useEffect(() => {
    if (!searchQuery) return;
    let active = true;
    // Delay fetch until after render so state is flushed
    const id = setTimeout(() => {
      if (active) onSearch(searchQuery);
    }, 0);
    return () => { active = false; clearTimeout(id); };
  }, [searchQuery, onSearch]);

  return null;
}

export default function HomeClient({ initialProducts, initialTotal }: HomeClientProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [total, setTotal] = useState(initialTotal);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(initialProducts.length < initialTotal);
  const [fetchError, setFetchError] = useState(false);
  const observerTarget = useRef<HTMLDivElement>(null);
  const isFetching = useRef(false);
  // Current page tracking (ref, not state — it was write-only state before)
  const pageRef = useRef(1);
  // Aborts the in-flight fetch when a newer user-initiated fetch supersedes it
  const abortRef = useRef<AbortController | null>(null);

  const fetchPage = useCallback(
    async (
      pageNum: number,
      category: string,
      opts?: { reset?: boolean; search?: string; cancelPrevious?: boolean }
    ) => {
      const { reset = false, search = "", cancelPrevious = false } = opts || {};
      // User-initiated fetches (search/filter/retry) supersede any in-flight scroll
      // fetch instead of being silently dropped (the old isFetching guard lost them).
      if (cancelPrevious) abortRef.current?.abort();
      if (isFetching.current && !cancelPrevious) return;

      const controller = new AbortController();
      abortRef.current = controller;
      isFetching.current = true;
      setLoading(true);
      setFetchError(false);
      try {
        const searchUrlParam = search ? `&search=${encodeURIComponent(search)}` : "";
        const res = await fetch(
          `/api/products?page=${pageNum}&limit=${PAGE_LIMIT}&category=${category}${searchUrlParam}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        const data = await res.json();
        // A superseded fetch must not overwrite the newer one's results
        if (controller.signal.aborted) return;
        setProducts((prev) => (reset ? data.products : [...prev, ...data.products]));
        setTotal(data.total);
        setHasMore(Boolean(data.hasMore ?? (pageNum < (data.totalPages ?? 0))));
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return;
        console.error("Error fetching products:", e);
        setFetchError(true);
      } finally {
        // Only the CURRENT controller clears shared flags — an aborted fetch
        // must not reset the flags of the fetch that replaced it
        if (abortRef.current === controller) {
          setLoading(false);
          isFetching.current = false;
        }
      }
    },
    []
  );

  // Called by SearchParamSync when the ?search= param changes (Header search)
  const handleSearch = useCallback((q: string) => {
    setSearchQuery(q);
    pageRef.current = 1;
    setProducts([]);
    fetchPage(1, activeCategory, { reset: true, search: q, cancelPrevious: true });
  }, [activeCategory, fetchPage]);

  const handleFilterChange = useCallback((filters: {
    category: string;
    viewMode: "grid" | "list";
    startDate: string;
    endDate: string;
    timeFrame: string;
    share: string;
  }) => {
    setViewMode(filters.viewMode);

    if (filters.category !== activeCategory) {
      setActiveCategory(filters.category);
      pageRef.current = 1;
      setProducts([]);
      fetchPage(1, filters.category, { reset: true, cancelPrevious: true });
    }
  }, [activeCategory, fetchPage]);

  // Infinite scroll: load next page when sentinel comes into view
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isFetching.current) {
          const next = pageRef.current + 1;
          pageRef.current = next;
          fetchPage(next, activeCategory, { search: searchQuery });
        }
      },
      { threshold: 0.1 }
    );
    if (observerTarget.current) observer.observe(observerTarget.current);
    return () => {
      observer.disconnect();
      abortRef.current?.abort(); // in-flight scroll fetch must not resolve after unmount
    };
  }, [hasMore, activeCategory, searchQuery, fetchPage]);

  return (
    <>
      <Suspense fallback={null}>
        <SearchParamSync onSearch={handleSearch} />
      </Suspense>
      <FilterBar onFilterChange={handleFilterChange} />

      {fetchError ? (
        // Fetch failure is an ERROR, not an empty catalog — show retry, not
        // the misleading "No products found" grid the old code rendered.
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-gray-700 font-medium">Couldn&apos;t load products</p>
          <p className="text-gray-400 text-sm mt-1">Something went wrong. Please try again.</p>
          <button
            onClick={() => {
              pageRef.current = 1;
              setProducts([]);
              fetchPage(1, activeCategory, { reset: true, search: searchQuery, cancelPrevious: true });
            }}
            className="mt-5 px-5 py-2.5 rounded-lg bg-black text-white text-sm font-medium hover:bg-gray-800 transition-colors"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          <ProductGrid products={products} viewMode={viewMode} loading={loading} />

          {/* Infinite scroll sentinel */}
          {hasMore && (
            <div ref={observerTarget} className="flex justify-center py-6">
              {loading && (
                <div className="flex items-center gap-2 text-gray-400">
                  <svg
                    className="animate-spin h-5 w-5 text-gray-400"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    {[...Array(12)].map((_, i) => (
                      <rect
                        key={i}
                        x="11"
                        y="2"
                        width="2"
                        height="5.5"
                        rx="1"
                        fill="currentColor"
                        transform={`rotate(${i * 30} 12 12)`}
                        opacity={0.1 + (i / 11) * 0.9}
                      />
                    ))}
                  </svg>
                  <span className="text-[13px]">Loading...</span>
                </div>
              )}
            </div>
          )}

          {!hasMore && products.length > 0 && (
            <p className="text-center text-[12px] text-gray-400 pb-6">
              All {total.toLocaleString()} products loaded
            </p>
          )}
        </>
      )}
    </>
  );
}
