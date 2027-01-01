"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Search, X } from "lucide-react";
import { SearchKeys } from "./search-keys";
import { SearchLead, spokenLead, type SearchLeadText } from "./search-lead";
import { SearchResultRow, type SearchResult } from "./search-result-row";

type Props = {
  label: string;
  placeholder: string;
  // What it finds, in the plural: "features", "results".
  noun: string;
  enterHint: string;
  suggestions: string[];
  query: string;
  // The words to mark in the results; none while the query says nothing.
  words: string[];
  results: SearchResult[];
  // Said over the results when they answer something other than what was typed.
  lead?: SearchLeadText;
  // While the results can't be shown yet, what to say instead.
  notice?: { text: string; retry?: () => void };
  onQuery: (query: string) => void;
  onPick: (index: number, newTab: boolean) => void;
  onClose: () => void;
};

export function SearchDialog({
  label,
  placeholder,
  noun,
  enterHint,
  suggestions,
  query,
  words,
  results,
  lead,
  notice,
  onQuery,
  onPick,
  onClose,
}: Props) {
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    inputRef.current?.focus();
    return () => {
      root.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const ask = (next: string) => {
    onQuery(next);
    setActive(0);
  };

  const onInputKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (index + step + results.length) % results.length);
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (results[active]) onPick(active, event.metaKey || event.ctrlKey);
      else notice?.retry?.();
    } else if (event.key === "Tab") {
      event.preventDefault();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-gray-950/40 px-3 pt-3 backdrop-blur-sm sm:px-6 sm:pt-[12vh] dark:bg-black/60"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="switcher-in flex max-h-[min(36rem,calc(100dvh-1.5rem))] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl shadow-gray-900/20 sm:max-h-[70vh] dark:border-gray-800 dark:bg-[#171717] dark:shadow-black/60"
      >
        <div className="flex items-center gap-3 border-b border-gray-200 px-4 dark:border-gray-800">
          <Search className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-label={label}
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
            value={query}
            onChange={(event) => ask(event.target.value)}
            onKeyDown={onInputKey}
            placeholder={placeholder}
            autoComplete="off"
            spellCheck={false}
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100 [&::-webkit-search-cancel-button]:hidden"
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={onClose}
            aria-label="Close search"
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/[0.06] dark:hover:text-gray-200"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <p className="sr-only" aria-live="polite">
          {words.length > 0 ? (notice?.text ??
              `${lead ? `${spokenLead(lead)} ` : ""}${results.length} ${noun} found`) : ""}
        </p>

        {words.length === 0 ? (
          <div className="px-4 py-5">
            <p className="text-[13px] text-gray-500 dark:text-gray-400">Try one of these</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {suggestions.map((word) => (
                <button
                  key={word}
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    ask(word);
                    inputRef.current?.focus();
                  }}
                  className="min-h-9 rounded-full border border-gray-200 px-3 text-[13px] text-gray-700 transition-colors duration-200 hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900 dark:border-gray-800 dark:text-gray-300 dark:hover:border-gray-700 dark:hover:bg-white/[0.04] dark:hover:text-white"
                >
                  {word}
                </button>
              ))}
            </div>
          </div>
        ) : notice ? (
          <div className="px-4 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
            <p>{notice.text}</p>
            {notice.retry && (
              <button
                type="button"
                tabIndex={-1}
                onClick={notice.retry}
                className="mt-3 min-h-9 rounded-full border border-gray-200 px-4 text-[13px] font-medium text-gray-700 transition-colors duration-200 hover:border-gray-300 hover:text-gray-900 dark:border-gray-800 dark:text-gray-300 dark:hover:border-gray-700 dark:hover:text-white"
              >
                Try again
              </button>
            )}
          </div>
        ) : results.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
              No {noun} for “{query.trim()}”
            </p>
            <p className="mt-1 text-[13px] text-gray-500 dark:text-gray-400">
              Try a shorter or different word.
            </p>
          </div>
        ) : (
          <>
          {lead && <SearchLead {...lead} />}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={`Matching ${noun}`}
            className="flex-1 overflow-y-auto overscroll-contain p-2"
          >
            {results.map((result, index) => (
              <SearchResultRow
                key={result.id}
                id={`${listId}-${index}`}
                result={result}
                words={words}
                selected={index === active}
                onPoint={() => setActive(index)}
                onPick={(newTab) => onPick(index, newTab)}
              />
            ))}
          </ul>
          </>
        )}

        <SearchKeys enterHint={enterHint} />
      </div>
    </div>
  );
}
