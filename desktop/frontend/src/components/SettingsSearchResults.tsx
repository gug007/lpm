import type { SettingsSearchEntry } from "../settings-registry";
import type { SearchGroup } from "../settingsSearchHits";
import { SearchHighlight } from "./SearchHighlight";
import { SettingsSearchResult } from "./SettingsSearchResult";

interface SettingsSearchResultsProps {
  groups: SearchGroup[];
  query: string;
  hints: string[];
  selectedIndex: number;
  /// The result whose page is showing.
  openedId: string | null;
  keysOf: (entry: SettingsSearchEntry) => string | undefined;
  onActivate: (entry: SettingsSearchEntry) => void;
  onHover: (index: number) => void;
  onHint: (hint: string) => void;
}

export function SettingsSearchResults({
  groups,
  query,
  hints,
  selectedIndex,
  openedId,
  keysOf,
  onActivate,
  onHover,
  onHint,
}: SettingsSearchResultsProps) {
  if (groups.length === 0) {
    return (
      <div className="px-2.5 py-3 text-xs">
        <p className="text-[var(--text-secondary)]">No matches for “{query.trim()}”.</p>
        {hints.length > 0 && (
          <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">
            Try{" "}
            {hints.map((hint, i) => (
              <span key={hint}>
                {i > 0 && ", "}
                <button
                  type="button"
                  onClick={() => onHint(hint)}
                  className="text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline"
                >
                  “{hint}”
                </button>
              </span>
            ))}
            …
          </p>
        )}
      </div>
    );
  }
  const openedHere = groups.some((g) => g.hits.some((h) => h.entry.id === openedId));
  // Once one is open it wears the mark, and the one Enter would open is fainter.
  const cursor = openedHere ? "bg-[var(--bg-hover)]" : "bg-[var(--bg-active)]";
  const starts = groups.map((_, g) => groups.slice(0, g).reduce((n, prev) => n + prev.hits.length, 0));
  return (
    <div className="flex flex-col">
      {groups[0].elsewhere && (
        <p className="px-2.5 pb-0.5 pt-3 text-xs text-[var(--text-secondary)]">No setting matches “{query.trim()}”.</p>
      )}
      {groups.map((group, g) => (
        <div key={group.page} role="group" aria-label={group.page} className="mb-1">
          <div className="mb-0.5 mt-2 px-2.5 text-[10px] font-medium uppercase tracking-[0.09em] text-[var(--text-muted)]">
            {group.elsewhere ? group.page : <SearchHighlight text={group.page} query={query} />}
          </div>
          {group.hits.map((hit, i) => {
            const at = starts[g] + i;
            const active = at === selectedIndex;
            const opened = hit.entry.id === openedId;
            return (
              <SettingsSearchResult
                key={hit.entry.id}
                hit={hit}
                query={query}
                keys={keysOf(hit.entry)}
                active={active}
                opened={opened}
                background={
                  opened ? "bg-[var(--bg-active)]" : active ? cursor : "hover:bg-[var(--bg-hover)]"
                }
                onActivate={() => onActivate(hit.entry)}
                onHover={() => onHover(at)}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
