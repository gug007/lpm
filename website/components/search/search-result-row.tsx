import { CornerDownLeft } from "lucide-react";
import { SearchHighlight } from "./search-highlight";

export type SearchResult = {
  id: string;
  title: string;
  // Where it is: the feature's area, the docs page.
  meta: string;
  body: string;
};

export function SearchResultRow({
  id,
  result,
  words,
  selected,
  onPoint,
  onPick,
}: {
  id: string;
  result: SearchResult;
  words: string[];
  selected: boolean;
  onPoint: () => void;
  onPick: (newTab: boolean) => void;
}) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={selected}
      onMouseMove={onPoint}
      onClick={(event) => onPick(event.metaKey || event.ctrlKey)}
      className={`flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 ${
        selected ? "bg-gray-100 dark:bg-white/[0.06]" : ""
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
            <SearchHighlight text={result.title} words={words} />
          </span>
          <span className="max-w-[45%] shrink-0 truncate text-[11px] text-gray-500 dark:text-gray-400">
            {result.meta}
          </span>
        </span>
        <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-gray-500 dark:text-gray-400">
          <SearchHighlight text={result.body} words={words} />
        </span>
      </span>
      <CornerDownLeft
        className={`mt-1 h-3.5 w-3.5 shrink-0 text-gray-400 ${selected ? "" : "invisible"}`}
        aria-hidden
      />
    </li>
  );
}
