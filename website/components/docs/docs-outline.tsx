"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { offCenter } from "@/lib/off-center";
import {
  DOCS_LINK,
  DOCS_LINK_ACTIVE,
  DOCS_LINK_INACTIVE,
} from "./docs-nav-styles";
import { useDocsOutline } from "./docs-outline-provider";

// In the docs menu the outline sits inside a <details> that would otherwise
// stay open over the part the reader just jumped to.
const closeMenu = (event: MouseEvent<HTMLAnchorElement>) =>
  event.currentTarget.closest("details")?.removeAttribute("open");

export function DocsOutline({
  inMenu = false,
  className,
}: {
  inMenu?: boolean;
  className?: string;
}) {
  const { entries, active } = useDocsOutline();
  const ref = useRef<HTMLElement>(null);

  // A long outline scrolls on its own, so it follows the part being read.
  useEffect(() => {
    const nav = ref.current;
    if (!nav || nav.scrollHeight <= nav.clientHeight) return;
    const link = nav.querySelector("[aria-current]");
    if (!link) {
      nav.scrollTop = 0;
      return;
    }
    const box = nav.getBoundingClientRect();
    const { top, bottom } = link.getBoundingClientRect();
    if (top < box.top || bottom > box.bottom) nav.scrollTop += offCenter(nav, link).y;
  }, [active]);

  if (entries.length < 2) return null;

  return (
    <nav ref={ref} aria-label="On this page" className={className}>
      <p className="mb-1.5 text-[12px] font-semibold text-gray-900 dark:text-gray-100">
        On this page
      </p>
      <ul className="border-l border-gray-200 dark:border-gray-800">
        {entries.map((entry) => (
          <li key={entry.id}>
            <a
              href={`#${entry.id}`}
              aria-current={entry.id === active ? "location" : undefined}
              onClick={inMenu ? closeMenu : undefined}
              className={`${DOCS_LINK} ${entry.level === 3 ? "pl-6" : "pl-3"} ${
                entry.id === active ? DOCS_LINK_ACTIVE : DOCS_LINK_INACTIVE
              }`}
            >
              {entry.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
