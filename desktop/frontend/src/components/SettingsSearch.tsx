import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { useKeyboardShortcut } from "../hooks/useKeyboardShortcut";
import { isImeComposing } from "../imeComposing";
import { chordLabel } from "../keys";
import { isMac } from "../platform";
import type { SettingsSearchEntry } from "../settings-registry";
import { groupSearchResults } from "../settingsSearchHits";
import { SettingsSearchResults } from "./SettingsSearchResults";
import { blockingDialogOpen } from "./ui/blockingDialog";

// ⌘F, as in the terminals and the chat. A Mac's ⌃F stays with the field it is
// pressed in, where it moves the caret, and the config editor has its own Find.
const FIND = { key: "f", meta: true, shift: false, alt: false, cmdOnly: true, inCodeEditor: false, preventDefault: false };

// The keys step aside where a narrow sidebar has no room for them after the
// box's own words.
const KEYS_ROOM = isMac ? "@max-[176px]:hidden" : "@max-[222px]:hidden";

interface SettingsSearchProps {
  query: string;
  onQueryChange: (query: string) => void;
  results: SettingsSearchEntry[];
  hints: string[];
  /// The result whose page is showing.
  openedId: string | null;
  keysOf: (entry: SettingsSearchEntry) => string | undefined;
  onActivate: (entry: SettingsSearchEntry) => void;
}

export function SettingsSearch({
  query,
  onQueryChange,
  results: ranked,
  hints,
  openedId,
  keysOf,
  onActivate,
}: SettingsSearchProps) {
  const active = query.trim() !== "";
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const groups = useMemo(() => groupSearchResults(ranked, query), [ranked, query]);
  const results = useMemo(() => groups.flatMap((g) => g.hits.map((h) => h.entry)), [groups]);

  useEffect(() => {
    setSelected(0);
  }, [query]);

  useKeyboardShortcut(
    FIND,
    (event) => {
      if (blockingDialogOpen()) return;
      event.preventDefault();
      event.stopPropagation();
      inputRef.current?.focus();
      inputRef.current?.select();
    },
    true,
    true,
  );

  const clampedSelected = Math.min(selected, Math.max(results.length - 1, 0));

  const search = (next: string) => {
    onQueryChange(next);
    inputRef.current?.focus();
  };

  const activate = (entry: SettingsSearchEntry) => {
    setSelected(results.indexOf(entry));
    onActivate(entry);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isImeComposing(e) || !active || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((clampedSelected + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((clampedSelected - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      activate(results[clampedSelected]);
    }
  };

  return (
    <div
      className="mb-3"
      data-settings-search
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !query || isImeComposing(e)) return;
        e.preventDefault();
        search("");
      }}
    >
      <div className="relative @container">
        <Search
          size={14}
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search settings"
          aria-label="Search settings"
          spellCheck={false}
          className={`w-full rounded-md border border-[var(--border)] bg-[var(--bg-primary)] py-1.5 pl-8 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]/40 ${
            query ? "pr-8" : "pr-2"
          }`}
        />
        {query ? (
          <button
            type="button"
            onClick={() => search("")}
            aria-label="Clear search"
            title="Clear search"
            className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X size={13} />
          </button>
        ) : (
          <kbd
            aria-hidden
            className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[var(--border)] bg-[var(--bg-primary)] px-1 font-sans text-[10px] leading-4 text-[var(--text-muted)] ${KEYS_ROOM}`}
          >
            {chordLabel(FIND)}
          </kbd>
        )}
      </div>
      {active && (
        // The mouse leaves the keyboard in the box, so ↑ and ↓ go on from the
        // result it opened.
        <div
          className="mt-2"
          onMouseDown={(e) => {
            e.preventDefault();
            inputRef.current?.focus({ preventScroll: true });
          }}
        >
          <SettingsSearchResults
            groups={groups}
            query={query}
            hints={hints}
            selectedIndex={clampedSelected}
            openedId={openedId}
            keysOf={keysOf}
            onActivate={activate}
            onHover={setSelected}
            onHint={search}
          />
        </div>
      )}
    </div>
  );
}
