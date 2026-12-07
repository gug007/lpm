"use client";

import { useEffect, useRef } from "react";

export type MenuItem = { label: string; onSelect: () => void };
export type MenuPlace = { x: number; y: number };

const WIDTH = 188;

// The chat's ⋯ and right-click menu, as lpm draws it: closes on a pick, a
// click elsewhere, Escape or a scroll.
export function ChatMenu({ items, at, onClose }: { items: MenuItem[]; at: MenuPlace; onClose: () => void }) {
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    menu.current?.querySelector("button")?.focus();
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", onClose, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", onClose);
    };
  }, [onClose]);

  const left = Math.max(8, Math.min(at.x, window.innerWidth - WIDTH - 8));
  return (
    <div
      ref={menu}
      role="menu"
      style={{ left, top: at.y, width: WIDTH }}
      className="fixed z-50 rounded-lg border border-[#333333] bg-[#262626] p-1 text-[13px] text-[#e5e5e5] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)]"
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          onClick={() => {
            item.onSelect();
            onClose();
          }}
          className="flex h-8 w-full items-center rounded-md px-2.5 text-left hover:bg-white/[0.08] focus-visible:bg-white/[0.08] focus-visible:outline-none"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
