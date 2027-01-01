import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { isImeComposing } from "../../imeComposing";
import { useInlineBox } from "../../store/overlay";
import { XIcon } from "../icons";
import { IconBtn } from "../terminal/IconBtn";
import { ArrowDownIcon, ChevronUpIcon, SearchIcon } from "../terminal/icons";
import { findResultsLabel } from "../terminal/terminalFind";
import type { PageFind } from "./useFindOnPage";

/** Find for a browser tab or a mini app: at the page's top right, or above the page where
 *  nothing can be drawn over it. */
export function PageFindBar({ find, over, shown }: { find: PageFind; over: boolean; shown: boolean }) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useInlineBox(boxRef, over && shown);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [find.request]);

  const step = (by: -1 | 1) => {
    if (query) find.find(query, by);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      find.close();
    } else if (e.key === "Enter" && !isImeComposing(e)) {
      e.preventDefault();
      step(e.shiftKey ? -1 : 1);
    }
  };

  const none = find.results?.count === 0;

  return (
    <div
      ref={boxRef}
      role="search"
      className={`flex items-center gap-1 border-[var(--terminal-header-border)] bg-[var(--terminal-header)] px-2 py-1 ${
        over ? "absolute right-2 top-2 z-30 max-w-[calc(100%-1rem)] rounded-md border shadow-md" : "border-b"
      }`}
    >
      <span className="text-[var(--terminal-header-text)]">
        <SearchIcon />
      </span>
      <input
        ref={inputRef}
        type="text"
        value={query}
        placeholder="Find"
        aria-label="Find on the page"
        spellCheck={false}
        onChange={(e) => {
          setQuery(e.target.value);
          find.find(e.target.value, 0);
        }}
        onKeyDown={onKeyDown}
        className={`min-w-0 bg-transparent font-mono text-[11px] outline-none placeholder:text-[var(--terminal-header-text)] ${
          over ? "w-40" : "flex-1"
        } ${none ? "text-[var(--accent-red)]" : "text-[var(--terminal-tab-active)]"}`}
      />
      <span
        aria-live="polite"
        className={`shrink-0 whitespace-nowrap text-[10px] tabular-nums ${find.results ? "px-1" : ""} ${
          none ? "text-[var(--accent-red)]" : "text-[var(--terminal-header-text)]"
        }`}
      >
        {find.results && findResultsLabel(find.results)}
      </span>
      <IconBtn onClick={() => step(-1)} title="Previous match (Shift+Enter)">
        <ChevronUpIcon />
      </IconBtn>
      <IconBtn onClick={() => step(1)} title="Next match (Enter)">
        <ArrowDownIcon />
      </IconBtn>
      <IconBtn onClick={find.close} title="Close (Esc)">
        <XIcon />
      </IconBtn>
    </div>
  );
}
