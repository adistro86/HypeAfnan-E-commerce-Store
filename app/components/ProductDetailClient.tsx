"use client";

import React, { useState, useCallback, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useTranslations } from "next-intl";
import type { Product } from "./ProductGrid";
import { useAppContext } from "../context/AppContext";
import { useCart } from "../context/CartContext";
import WishlistButton from "./WishlistButton";
import { buildSingleProductUrl } from "../lib/negotiate";
import { trackEvent } from "../lib/analytics";

interface ProductDetailClientProps {
  product: Product | null;
}

function ShareIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

function BackIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 32 32" fill="currentColor">
      <path d="M16 0C7.163 0 0 7.163 0 16c0 2.83.737 5.484 2.025 7.794L0 32l8.394-2.004A15.93 15.93 0 0 0 16 32c8.837 0 16-7.163 16-16S24.837 0 16 0zm0 29.333a13.3 13.3 0 0 1-6.789-1.858l-.487-.29-5.012 1.197 1.227-4.887-.318-.503A13.265 13.265 0 0 1 2.667 16C2.667 8.636 8.636 2.667 16 2.667S29.333 8.636 29.333 16 23.364 29.333 16 29.333zm7.288-9.896c-.397-.199-2.35-1.16-2.714-1.293-.365-.132-.63-.199-.896.2-.266.397-1.029 1.293-1.261 1.559-.232.266-.464.3-.861.1-.397-.199-1.677-.618-3.194-1.974-1.18-1.054-1.977-2.356-2.21-2.753-.232-.397-.025-.611.174-.808.179-.177.397-.464.596-.696.199-.232.266-.397.398-.663.132-.265.066-.497-.033-.696-.1-.199-.897-2.163-1.229-2.962-.323-.777-.651-.672-.897-.684-.232-.01-.497-.012-.762-.012-.265 0-.696.1-.1.06 1.294-1.062 1.294.993 0 1.36-.199.365-.397.563-.696.728-.299.166-1.129.44-2.16 1.327-1.323 1.112-2.094 2.793-2.094 2.793z" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="20" r="1" />
      <circle cx="18" cy="20" r="1" />
      <path d="M2 3h2.5l2.2 11.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L21 8H5.2" />
    </svg>
  );
}

export default function ProductDetailClient({ product }: ProductDetailClientProps) {
  const router = useRouter();
  const { locale, copyToClipboard, showToast } = useAppContext();
  const { addItem } = useCart();
  const t = useTranslations("productDetail");
  // For dispatched videos: auto-start on the first MP4 slide instead of the JPG thumbnail
  const initialSlide = useMemo(() => {
    if (!product) return 0;
    const id = product.goodsId || product.id || "";
    if (!id.toString().startsWith("dispatched_video_")) return 0;
    const allImgs: string[] = [];
    if (product.coverImage) allImgs.push(product.coverImage as string);
    if (product.imageUrl && !allImgs.includes(product.imageUrl as string)) allImgs.push(product.imageUrl as string);
    if (product.images) {
      for (const img of product.images as string[]) {
        if (!allImgs.includes(img)) allImgs.push(img);
      }
    }
    const mp4Idx = allImgs.findIndex(img => img.toLowerCase().endsWith(".mp4"));
    return mp4Idx !== -1 ? mp4Idx : 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.goodsId, product?.id]);

  const [selectedImageIdx, setSelectedImageIdx] = useState(() => initialSlide);

  const [, startTransition] = useTransition();

  const goBack = useCallback(() => {
    startTransition(() => router.push(`/${locale}`));
  }, [router, locale, startTransition]);

  const images = useMemo(() => {
    if (!product) return [];
    const imgs: string[] = [];
    if (product.coverImage) imgs.push(product.coverImage);
    if (product.imageUrl && !imgs.includes(product.imageUrl)) imgs.push(product.imageUrl);
    if (product.images) {
      for (const img of product.images) {
        if (!imgs.includes(img)) imgs.push(img);
      }
    }
    return imgs;
  }, [product]);

  const title = product?.title || product?.name || "";
  const searchCode = product?.searchCode || product?.goodsCode || "";
  const productId = product?.goodsId || product?.id || searchCode || "";

  // Use object-contain for products that need full image visibility (payments, non-cropped shots)
  const isPayment = (productId as string).startsWith("payment_");

  const whatsappUrl = useMemo(
    () => buildSingleProductUrl(title, searchCode, String(productId)),
    [title, searchCode, productId]
  );

  const handleAddToCart = useCallback(() => {
    if (!product) return;
    addItem(product, 1);
    showToast("Added to cart");
  }, [product, addItem, showToast]);

  const handleShare = useCallback(() => {
    if (navigator.share) {
      navigator.share({ title: title || "Product", url: window.location.href });
    } else {
      copyToClipboard(window.location.href, "Product link copied!");
    }
  }, [title, copyToClipboard]);

  const goPrevImage = useCallback(() => {
    setSelectedImageIdx((i) => (i - 1 + images.length) % images.length);
  }, [images.length]);

  const goNextImage = useCallback(() => {
    setSelectedImageIdx((i) => (i + 1) % images.length);
  }, [images.length]);

  return (
    <div className="min-h-screen bg-white relative flex justify-center pt-0 pb-10">
      <div className="w-full max-w-3xl mx-auto bg-white sm:rounded-2xl sm:shadow-2xl p-4 sm:p-8 animate-in zoom-in-95 duration-200">
        {/* Top row */}
        <div className="relative flex items-center justify-between pb-4 mb-4 border-b border-gray-100 gap-3">
          <button
            onClick={goBack}
            className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-50 shadow-sm text-gray-600 hover:text-gray-900 transition-all border border-gray-200 cursor-pointer shrink-0"
            aria-label="Go back to homepage"
          >
            <BackIcon />
          </button>

          <div className="absolute left-1/2 -translate-x-1/2 z-10 flex items-center justify-center gap-2 sm:gap-3 whitespace-nowrap">
            <button
              onClick={handleShare}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 rounded-full text-[12px] sm:text-[13px] text-gray-600 hover:bg-gray-50 transition-colors bg-transparent cursor-pointer shrink-0"
            >
              <ShareIcon />
              <span className="hidden sm:inline">{t("share")}</span>
            </button>

            {product && (
              <WishlistButton
                product={product}
                size={16}
                showLabel
                className="gap-1.5 px-3 py-1.5 border border-gray-300 rounded-full text-[12px] sm:text-[13px] text-gray-600 hover:bg-gray-50 hover:text-red-500 aria-pressed:text-red-500 transition-colors shrink-0 [&>span]:hidden sm:[&>span]:inline"
              />
            )}
          </div>

          {searchCode ? (
            <button
              onClick={() => copyToClipboard(searchCode, "Search code copied!")}
              className="text-[12px] sm:text-[13px] text-gray-600 hover:text-gray-900 transition-colors bg-transparent border border-gray-300 rounded-full px-3 py-1.5 cursor-pointer truncate max-w-[90px] sm:max-w-[240px] shrink-0"
              title="Click to copy search code"
            >
              <span className="font-medium">{t("searchCode")}: </span>
              <span className="truncate">{searchCode}</span>
            </button>
          ) : <div className="w-8 shrink-0" />}
        </div>

        {/* Images Gallery - horizontal scroll strip matching Szwego */}
        {images.length > 0 && (
          <div className="px-4">
            {/* Main large image */}
            {isPayment ? (
              // Payment screenshots: full natural size, no cropping, no box
              <div className="relative w-full mb-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={images[selectedImageIdx]}
                  alt={title || "payment"}
                  className="w-full h-auto block rounded-lg"
                  style={{ display: "block" }}
                />
                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={goPrevImage}
                      aria-label="Previous image"
                      className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition-colors cursor-pointer backdrop-blur-[1px]"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
                    </button>
                    <button
                      type="button"
                      onClick={goNextImage}
                      aria-label="Next image"
                      className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition-colors cursor-pointer backdrop-blur-[1px]"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 6 15 12 9 18" /></svg>
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="relative w-full bg-gray-100 overflow-hidden mb-2" style={{ aspectRatio: "1 / 1" }}>
                {images[selectedImageIdx]?.includes('SimpleHeroSection') ? (
                  <>
                    <Image
                      src="/images/Firstproductbg.jpeg"
                      alt="HypeAfnan Promo"
                      fill
                      priority
                      sizes="(max-width: 768px) 100vw, 720px"
                      className="object-cover"
                    />
                    <div className="absolute inset-0 bg-black/50" />
                    <div
                      className="absolute inset-0 flex flex-col items-center justify-center px-6 py-6 text-white z-10 text-center"
                      style={{ fontFamily: '"Arial Rounded MT Bold", "Arial Rounded MT", Arial, sans-serif' }}
                    >
                      <p className="text-3xl sm:text-4xl font-bold leading-none tracking-tight mb-4">HYPEAFNAN</p>
                      <div className="flex flex-col gap-3 items-center">
                        <div className="flex items-center gap-2">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                            <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
                          </svg>
                          <span className="text-base sm:text-lg">+923199775990</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                            <rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
                          </svg>
                          <span className="text-base sm:text-lg">Afnaninvain@gmail.com</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                            <circle cx="12" cy="12" r="10"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/><path d="M2 12h20"/>
                          </svg>
                          <span className="text-base sm:text-lg">hypeafnan.com</span>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  images[selectedImageIdx]?.toLowerCase().endsWith(".mp4") ? (
                    <video
                      src={images[selectedImageIdx]}
                      poster={typeof product?.coverImage === "string" ? product.coverImage : undefined}
                      controls
                      autoPlay
                      loop
                      playsInline
                      preload="metadata"
                      className="absolute inset-0 w-full h-full object-contain bg-black"
                    />
                  ) : (
                    <Image
                      src={images[selectedImageIdx]}
                      alt={title || "product"}
                      fill
                      priority
                      sizes="(max-width: 768px) 100vw, 720px"
                      className="object-cover"
                    />
                  )
                )}
                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={goPrevImage}
                      aria-label="Previous image"
                      className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition-colors cursor-pointer backdrop-blur-[1px]"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
                    </button>
                    <button
                      type="button"
                      onClick={goNextImage}
                      aria-label="Next image"
                      className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition-colors cursor-pointer backdrop-blur-[1px]"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 6 15 12 9 18" /></svg>
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Thumbnail strip */}
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`relative w-18 h-18 rounded-lg overflow-hidden shrink-0 cursor-pointer border-2 transition-all p-0 bg-gray-50 ${
                      selectedImageIdx === idx ? "border-[#38c172] shadow-xs" : "border-transparent opacity-60 hover:opacity-100"
                    }`}
                  >
                    {img.toLowerCase().endsWith(".mp4") ? (
                      <video
                        src={img}
                        muted
                        playsInline
                        preload="metadata"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <Image
                        src={img}
                        alt={`View ${idx + 1}`}
                        fill
                        sizes="72px"
                        className="object-cover"
                      />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Details Section - matching Szwego */}
        <div className="px-4 mt-4 pb-2">

          {/* Category breadcrumb */}
          {product?.category && (
            <div className="flex items-center gap-2 text-[13px] text-gray-500 mb-3">
              <span>Top</span>
              <span>/</span>
              <span>{product.category}</span>
            </div>
          )}



          {/* Title if present */}
          {title && (
            <p className="text-[15px] text-gray-800 mt-2">{title}</p>
          )}
        </div>

        {/* Bottom actions */}
        <div className="px-4 pt-2 pb-5 flex items-center justify-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={!product}
            className="flex items-center gap-1.5 px-5 py-2 bg-black text-white rounded-full text-[13px] font-medium hover:bg-gray-800 transition-colors shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Add to cart"
          >
            <CartIcon />
            <span>Add to Cart</span>
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent({ name: "negotiate_single_product", productId: String(productId) })}
            className="flex items-center gap-1.5 px-5 py-2 bg-[#25D366] text-white rounded-full text-[13px] font-medium hover:bg-[#20b858] transition-colors no-underline shadow-sm"
          >
            <WhatsAppIcon />
            <span>{t("consultingPrice")}</span>
          </a>
        </div>

        {/* Footer */}
        <div className="px-4 py-6 border-t border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-[24px] h-[24px] sm:w-[28px] sm:h-[28px] rounded-full overflow-hidden shrink-0">
              <Image
                src="/images/hypeafnancircularlogopic.png"
                alt="HypeAfnan Logo"
                width={28}
                height={28}
                className="w-full h-full object-cover"
              />
            </div>
            <span className="text-[15px] font-semibold text-gray-900">HypeAfnan</span>
          </div>
          <span className="text-[13px] text-gray-400">Contact Us : +923199775990</span>
        </div>
      </div>
    </div>
  );
}
