"use client";

import { useEffect, useState, type ReactNode, type RefObject } from "react";

export function LayoutMobilePreviewBar({
  target,
  children,
}: {
  target: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const [targetVisible, setTargetVisible] = useState(false);

  useEffect(() => {
    const node = target.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => setTargetVisible(entry.isIntersecting),
      { rootMargin: "-56px 0px 0px 0px", threshold: 0.5 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [target]);

  return (
    <div
      aria-hidden
      className={`sticky top-14 z-30 -mx-6 mb-8 border-b border-gray-200/70 bg-white/85 px-6 py-2 backdrop-blur-lg motion-safe:transition-opacity motion-safe:duration-200 lg:hidden dark:border-gray-800/70 dark:bg-[#111]/85 ${
        targetVisible ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {children}
    </div>
  );
}
