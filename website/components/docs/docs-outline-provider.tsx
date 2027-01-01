"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

type Entry = { id: string; label: string; level: 2 | 3 };

// The page's own linkable headings, so the outline can't drift from them.
const HEADINGS = "[data-docs-content] :is(h2, h3)[id]";
// Just under the sticky nav: the last heading above this line is the part
// being read.
const READING_LINE = 120;

function entryOf(heading: HTMLElement): Entry {
  return {
    id: heading.id,
    label: (
      heading.querySelector("[data-heading-label]") ?? heading
    ).textContent!.trim(),
    level: heading.tagName === "H3" ? 3 : 2,
  };
}

type Outline = { entries: Entry[]; active: string | null };

function useOutline(): Outline {
  const pathname = usePathname();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    let frame = 0;
    let headings: HTMLElement[] = [];
    const update = () => {
      frame = 0;
      let current: string | null = null;
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top > READING_LINE) break;
        current = heading.id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(() => {
      headings = Array.from(document.querySelectorAll<HTMLElement>(HEADINGS));
      setEntries(headings.map(entryOf));
      update();
    });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [pathname]);

  return { entries, active };
}

const OutlineContext = createContext<Outline>({ entries: [], active: null });

export const useDocsOutline = () => useContext(OutlineContext);

// The outline is on the page once for each width it has a place at, so the
// headings are read and followed here, once for all of them.
export function DocsOutlineProvider({ children }: { children: ReactNode }) {
  return <OutlineContext value={useOutline()}>{children}</OutlineContext>;
}
