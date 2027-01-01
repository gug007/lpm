"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { offCenter } from "@/lib/off-center";

// The sidebar's list of pages, scrolled so the open page's row is near its
// middle. "On this page" takes its room above a moment later, so the row is
// placed again whenever the list changes height, until the reader scrolls it.
export function DocsSidebarNav({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    let placed: number | null = null;
    const place = () => {
      const row = nav.querySelector('[aria-current="page"]');
      if (!row) return;
      const lowest = nav.scrollHeight - nav.clientHeight;
      if (placed !== null && Math.abs(nav.scrollTop - Math.min(placed, lowest)) > 2) return;
      nav.scrollTop += offCenter(nav, row).y;
      placed = nav.scrollTop;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);

  return (
    <nav ref={ref} aria-label="Docs" className="min-h-0 overflow-y-auto pb-6">
      {children}
    </nav>
  );
}
