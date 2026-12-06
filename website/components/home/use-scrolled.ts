"use client";

import { useEffect, useState } from "react";

// Whether the visitor has scrolled the page down at least `distance` px: past
// a nudge of the trackpad, so they're reading on. Once true it stays true.
export function useScrolled(distance: number) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (scrolled) return;
    const check = () => {
      if (window.scrollY >= distance) setScrolled(true);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, [distance, scrolled]);
  return scrolled;
}
