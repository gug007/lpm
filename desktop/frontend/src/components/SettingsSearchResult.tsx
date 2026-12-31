import { useEffect, useRef } from "react";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { isElsewhere, type SearchHit } from "../settingsSearchHits";
import { SearchHighlight } from "./SearchHighlight";
import { ShortcutKeys } from "./settings/ShortcutKeys";

interface SettingsSearchResultProps {
  hit: SearchHit;
  query: string;
  // The keys of a shortcut, drawn at its right.
  keys?: string;
  // Under the arrow keys or the mouse: what Enter opens.
  active: boolean;
  // Its page is the one showing beside the list.
  opened: boolean;
  background: string;
  onActivate: () => void;
  onHover: () => void;
}

export function SettingsSearchResult({
  hit,
  query,
  keys,
  active,
  opened,
  background,
  onActivate,
  onHover,
}: SettingsSearchResultProps) {
  const { entry } = hit;
  // The keys are on show, so they say why they matched by themselves.
  const keywords = hit.keywords.filter((k) => k !== keys);
  const Arrow = isElsewhere(entry) ? ArrowUpRight : ChevronRight;
  const ref = useRef<HTMLButtonElement>(null);

  // Arrow keys can move the selection out of view; a hovered result is already
  // in it, and scrolling under the pointer would move the selection again.
  useEffect(() => {
    const el = ref.current;
    if (active && el && !el.matches(":hover")) el.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={onActivate}
      onMouseMove={onHover}
      aria-current={opened ? "true" : undefined}
      className={`flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left transition-colors ${
        keys ? "flex-wrap" : ""
      } ${background}`}
    >
      <span className={`min-w-0 ${keys ? "flex-[1_1_9rem]" : "flex-1"}`}>
        <span
          className={`block text-[13px] text-[var(--text-primary)] ${keys ? "break-words" : "truncate"} ${
            opened ? "font-medium" : ""
          }`}
        >
          <SearchHighlight text={entry.label} query={query} />
        </span>
        <span className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[var(--text-muted)]">
          {keywords.length > 0 ? (
            <>
              Matched “{query.trim()}” in: <SearchHighlight text={keywords.join(", ")} query={query} />
            </>
          ) : (
            entry.description && <SearchHighlight text={entry.description} query={query} />
          )}
        </span>
      </span>
      {keys && (
        <span className="ml-auto max-w-full shrink-0">
          <ShortcutKeys label={keys} />
        </span>
      )}
      {entry.kind === "view" && <Arrow size={14} className="mt-0.5 shrink-0 text-[var(--text-muted)]" />}
    </button>
  );
}
