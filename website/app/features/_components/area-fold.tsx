"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ChevronDown, ChevronUp } from "lucide-react";
import AreaPreview from "./area-preview";
import { revealArea, REVEAL_EVENT } from "./feature-id";

type Fold = "folded" | "preview" | "full";

type Props = {
  id: string;
  name: string;
  title: string;
  highlights: string[];
  count: number;
  defaultOpen: boolean;
  tinted: boolean;
  children: ReactNode;
};

// On a phone an area starts as one row of a list that shows them all, opens to
// its main features, and from there to everything in it. Wider screens always
// show the whole area. A link to the area opens it, and a search result or a
// shared link to one feature opens all of it.
export default function AreaFold({
  id,
  name,
  title,
  highlights,
  count,
  defaultOpen,
  tinted,
  children,
}: Props) {
  const [fold, setFold] = useState<Fold>(defaultOpen ? "preview" : "folded");
  const section = useRef<HTMLElement>(null);
  const header = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const panelId = `${id}-panel`;

  useEffect(() => {
    const hash = `#${id}`;
    const open = () => setFold((was) => (was === "folded" ? "preview" : was));
    const onHash = () => {
      if (window.location.hash === hash) open();
    };
    // A second tap on the same link doesn't change the hash.
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element).closest(`a[href="${hash}"]`)) open();
    };
    const onReveal = (event: Event) => {
      if ((event as CustomEvent<string>).detail === id) {
        flushSync(() => setFold("full"));
      }
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    window.addEventListener(REVEAL_EVENT, onReveal);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
      window.removeEventListener(REVEAL_EVENT, onReveal);
    };
  }, [id]);

  const showAll = () => {
    revealArea(id);
    body.current?.focus({ preventScroll: true });
  };

  const foldFromBottom = () => {
    flushSync(() => setFold("folded"));
    section.current?.scrollIntoView({ block: "start" });
    header.current?.focus({ preventScroll: true });
  };

  return (
    <section
      ref={section}
      id={id}
      aria-labelledby={`${id}-title`}
      className={`scroll-mt-12 border-gray-200 max-sm:mx-4 max-sm:mt-2.5 max-sm:rounded-2xl max-sm:border sm:scroll-mt-28 sm:border-t sm:py-24 dark:border-gray-800 ${
        tinted ? "sm:bg-gray-50/70 sm:dark:bg-white/[0.015]" : ""
      }`}
    >
      <h2 className="sm:hidden">
        <button
          ref={header}
          type="button"
          aria-expanded={fold !== "folded"}
          aria-controls={panelId}
          onClick={() => setFold(fold === "folded" ? "preview" : "folded")}
          className="flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold tracking-tight text-gray-900 dark:text-white">
              {name}
            </span>
            <span className="mt-0.5 block text-sm leading-snug font-normal text-gray-600 dark:text-gray-400">
              {title}
            </span>
          </span>
          <span className="text-sm font-normal tabular-nums text-gray-500 dark:text-gray-400">
            {count}
            <span className="sr-only"> features</span>
          </span>
          <ChevronDown
            aria-hidden
            className={`h-4 w-4 shrink-0 text-gray-700 transition-transform duration-200 dark:text-gray-300 ${
              fold === "folded" ? "" : "rotate-180"
            }`}
          />
        </button>
      </h2>
      <div id={panelId}>
        {fold === "preview" && (
          <AreaPreview
            areaId={id}
            highlights={highlights}
            count={count}
            onShowAll={showAll}
          />
        )}
        <div
          ref={body}
          tabIndex={-1}
          className={`outline-none max-sm:px-4 max-sm:pt-1 max-sm:pb-4 ${
            fold === "full" ? "" : "hidden sm:block noscript:block"
          }`}
        >
          {children}
          <button
            type="button"
            onClick={foldFromBottom}
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-1.5 text-sm font-medium text-gray-600 sm:hidden dark:text-gray-300"
          >
            Fold {name}
            <ChevronUp className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
    </section>
  );
}
