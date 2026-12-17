"use client";

import React, { useCallback } from "react";
import type { Product } from "../types/product";
import { useWishlist, wishlistProductId } from "../context/WishlistContext";
import { useAppContext } from "../context/AppContext";

interface WishlistButtonProps {
  product: Product;
  className?: string;
  size?: number;
  showLabel?: boolean;
}

export default function WishlistButton({
  product,
  className = "",
  size = 16,
  showLabel = false,
}: WishlistButtonProps) {
  const { hasItem, toggleItem } = useWishlist();
  const { showToast } = useAppContext();
  const id = wishlistProductId(product);
  const active = id ? hasItem(id) : false;

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const result = toggleItem(product);
      if (result === "added") showToast("Added to wishlist");
      else if (result === "removed") showToast("Removed from wishlist");
      else if (result === "limit") showToast(`Wishlist is full (50 items max)`);
    },
    [product, toggleItem, showToast]
  );

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!id}
      aria-label={active ? "Remove from wishlist" : "Add to wishlist"}
      aria-pressed={active}
      title={active ? "Remove from wishlist" : "Add to wishlist"}
      className={`inline-flex items-center justify-center cursor-pointer disabled:opacity-50 ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={active ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21.2l7.7-7.7 1.1-1.1a5.5 5.5 0 0 0 0-7.8z" />
      </svg>
      {showLabel && <span>{active ? "Wishlisted" : "Wishlist"}</span>}
    </button>
  );
}
