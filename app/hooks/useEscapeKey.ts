"use client";

import { useEffect } from "react";

// Escape-to-close for modals (audit H6: no modal had keyboard support).
// Shared hook so every dialog behaves identically.
export function useEscapeKey(enabled: boolean, onEscape: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onEscape();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [enabled, onEscape]);
}
