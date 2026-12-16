"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import FilterBar, { type FilterValues } from "./FilterBar";
import {
  EMPTY_LISTING_FILTERS,
  listingFiltersDiffer,
  type ListingDateFilters,
} from "../lib/dateFilter";
import ProductGrid from "./ProductGrid";
import type { Product } from "./ProductGrid";

import { useSearchParams } from "next/navigation";

const PAGE_LIMIT = 300;

interface HomeClientProps {
  initialProducts: Product[];
  initialTotal: number;
}

export default function HomeClient({ initialProducts, initialTotal }: HomeClientProps) {
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(initialTotal);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(initialProducts.length < initialTotal);
  const observerTarget = useRef<HTMLDivElement>(null);
  const isFetching = useRef(false);
  const filtersRef = useRef<ListingDateFilters>(EMPTY_LISTING_FILTERS);

  const fetchPage = useCallback(async (
    pageNum: number,
    category: string,
    reset = false,
    search = "",
    filters: ListingDateFilters = filtersRef.current
  ) => {
    if (isFetching.current) return;
    isFetching.current = true;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(pageNum),
        limit: String(PAGE_LIMIT),
        category,
      });
      if (search) params.set("search", search);
      if (filters.startDate) params.set("startDate", filters.startDate);
      if (filters.endDate) params.set("endDate", filters.endDate);
      params.set("tzOffset", String(filters.tzOffset));
      const res = await fetch(`/api/products?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();
      setProducts((prev) => (reset ? data.products : [...prev, ...data.products]));
      setTotal(data.total);
      setHasMore(pageNum < data.totalPages);
    } catch (e) {
      console.error("Error fetching products:", e);
    } finally {
      setLoading(false);
      isFetching.current = false;
    }
  }, []);

  // Sync search param changes from Header search
  useEffect(() => {
    if (!searchQuery) return;
    let active = true;
    setPage(1);
    setProducts([]);
    // Delay fetch until after render so state is flushed
    const id = setTimeout(() => {
      if (active) fetchPage(1, activeCategory, true, searchQuery, filtersRef.current);
    }, 0);
    return () => { active = false; clearTimeout(id); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  const handleFilterChange = useCallback((filters: FilterValues) => {
    setViewMode(filters.viewMode);

    const nextFilters: ListingDateFilters = {
      startDate: filters.startDate,
      endDate: filters.endDate,
      timeFrame: filters.timeFrame,
      tzOffset: filters.tzOffset,
    };
    const filtersChanged = listingFiltersDiffer(filtersRef.current, nextFilters);
    const categoryChanged = filters.category !== activeCategory;
    filtersRef.current = nextFilters;

    if (filtersChanged || categoryChanged) {
      if (categoryChanged) setActiveCategory(filters.category);
      setPage(1);
      setProducts([]);
      fetchPage(1, filters.category, true, searchQuery, nextFilters);
    }
  }, [activeCategory, fetchPage, searchQuery]);

  // Infinite scroll: load next page when sentinel comes into view
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isFetching.current) {
          setPage((prev) => {
            const next = prev + 1;
            fetchPage(next, activeCategory, false, searchQuery, filtersRef.current);
            return next;
          });
        }
      },
      { threshold: 0.1 }
    );
    if (observerTarget.current) observer.observe(observerTarget.current);
    return () => observer.disconnect();
  }, [hasMore, activeCategory, searchQuery, fetchPage]);

  return (
    <>
      <FilterBar onFilterChange={handleFilterChange} />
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
  );
}
