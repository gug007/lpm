import { useCallback, useLayoutEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Loader2, Search } from "lucide-react";
import { CHAT_SEARCH_MIN } from "../../conversation/chatSearch";
import { matchesShortcut } from "../../hooks/useKeyboardShortcut";
import { isImeComposing } from "../../imeComposing";
import { awakeActs, chatActs, fileActs } from "../../palette/acts";
import { PALETTE_CHORD } from "../../palette/chord";
import type { Scored } from "../../palette/match";
import { flatRows, PER_KIND_ALL, searchPalette, withMoreRows, type PaletteGroup } from "../../palette/search";
import { awakeTimeItem } from "../../palette/sources/awake";
import { chatItems } from "../../palette/sources/chats";
import { fileGroup, withFiles } from "../../palette/sources/files";
import type { PeerClient } from "../../peer/usePeerState";
import type { Machines } from "../../palette/sources/where";
import { KIND_TITLES, nextScope, scopeDef, type PaletteItem, type PaletteScope } from "../../palette/types";
import { usePaletteChats } from "../../palette/usePaletteChats";
import { usePaletteFiles } from "../../palette/usePaletteFiles";
import { usePalette } from "../../store/palette";
import { Modal } from "../ui/Modal";
import { PaletteEmpty } from "./PaletteEmpty";
import { PaletteFooter } from "./PaletteFooter";
import { PaletteRow } from "./PaletteRow";
import { PaletteScopes } from "./PaletteScopes";
import { usePaletteItems } from "./usePaletteItems";

const asRow = (item: PaletteItem): Scored => ({ item, score: 0, ranges: [] });

// With the time that was typed among Keep awake's choices: "awake 45m".
function withAwakeTime(items: PaletteItem[], query: string): PaletteItem[] {
  const typed = items.some((item) => item.kind === "awake") ? awakeTimeItem(query, awakeActs, Date.now()) : null;
  return typed ? [...items.filter((item) => item.id !== typed.id), typed] : items;
}

// In All, a last row that takes the words to every project's chats.
function chatSearchRow(query: string, toChats: () => void): PaletteGroup {
  const words = query.trim();
  return {
    kind: "chat",
    title: KIND_TITLES.chat,
    rows: [
      asRow({
        id: "chat-search",
        kind: "chat",
        title: `Search chats for “${words}”`,
        stay: true,
        open: { label: "Search", run: toChats },
      }),
    ],
  };
}

export function CommandPalette({
  machines,
  peers,
  onClose,
}: {
  machines: Machines;
  peers: PeerClient[];
  onClose: () => void;
}) {
  const scope = usePalette((s) => s.scope);
  const setScope = usePalette((s) => s.setScope);
  const [query, setQuery] = useState(() => usePalette.getState().query);
  const [index, setIndex] = useState(0);
  const { items, projects, home } = usePaletteItems(machines, peers);
  const inChats = scope === "chats";
  const chats = usePaletteChats(projects, query, inChats);
  const files = usePaletteFiles(home?.root ?? "", query, scope === "all");

  const pickScope = useCallback(
    (next: PaletteScope) => {
      setScope(next);
      setIndex(0);
    },
    [setScope],
  );

  const groups = useMemo(() => {
    if (inChats) {
      const rows = chatItems(chats.hits, projects, query, chatActs, machines).map(asRow);
      return rows.length ? [{ kind: "chat" as const, title: KIND_TITLES.chat, rows }] : [];
    }
    const matched = searchPalette(withAwakeTime(items, query), query, scope);
    if (scope !== "all" || !query.trim()) return matched;
    const found = withFiles(withMoreRows(matched, pickScope), home && fileGroup(files, home, query, fileActs));
    if (query.trim().length >= CHAT_SEARCH_MIN) {
      found.push(chatSearchRow(query, () => pickScope("chats")));
    }
    return found;
  }, [inChats, chats.hits, projects, query, items, files, home, scope, pickScope, machines]);
  const rows = useMemo(() => flatRows(groups), [groups]);
  const at = Math.min(index, rows.length - 1);
  const current = at >= 0 ? rows[at] : undefined;

  useLayoutEffect(() => {
    if (current) document.getElementById(`palette-${current.item.id}`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const run = (row: Scored | undefined, alt: boolean) => {
    const target = alt ? row?.item.alt : row?.item.open;
    if (!row || !target) return;
    if (!row.item.stay) onClose();
    target.run();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    if (isImeComposing(e)) return;
    if (matchesShortcut(e.nativeEvent, PALETTE_CHORD) || e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown" || (e.ctrlKey && e.key === "n")) {
      e.preventDefault();
      setIndex((i) => (rows.length ? (Math.min(i, rows.length - 1) + 1) % rows.length : 0));
    } else if (e.key === "ArrowUp" || (e.ctrlKey && e.key === "p")) {
      e.preventDefault();
      setIndex((i) => (rows.length ? (Math.min(i, rows.length - 1) - 1 + rows.length) % rows.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(current, mod);
    } else if (e.key === "Tab") {
      e.preventDefault();
      pickScope(nextScope(scope, e.shiftKey ? -1 : 1));
    }
    // The app's own chords stay out while the palette has the keyboard; text
    // editing in the field still works, nothing here prevents it.
    if (mod || e.altKey) e.stopPropagation();
  };

  let rowAt = 0;
  return (
    <Modal
      open
      onClose={onClose}
      closeOnEscape={false}
      zIndexClassName="z-[75]"
      backdropClassName="bg-black/30"
      contentClassName="self-start mt-[12vh]"
    >
      <div className="switcher-in flex max-h-[70vh] w-[min(640px,92vw)] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl">
        <div className="flex items-center gap-2.5 px-4 py-3">
          <Search size={15} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={onKeyDown}
            placeholder={
              inChats
                ? "Find what was said in every project's chats"
                : scope === "all"
                  ? "Projects, tabs, services, actions, settings…"
                  : `Search ${scopeDef(scope).label.toLowerCase()}`
            }
            aria-label="Search"
            aria-controls="palette-list"
            aria-activedescendant={current ? `palette-${current.item.id}` : undefined}
            role="combobox"
            aria-expanded
            spellCheck={false}
            autoComplete="off"
            data-text-scope
            className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
          {inChats && chats.searching && (
            <Loader2 size={14} aria-label="Searching" className="shrink-0 animate-spin text-[var(--text-muted)]" />
          )}
        </div>
        <PaletteScopes scope={scope} onPick={pickScope} />
        <div id="palette-list" role="listbox" className="min-h-0 flex-1 overflow-y-auto border-t border-[var(--border)] p-1.5">
          {groups.length === 0 ? (
            <PaletteEmpty scope={scope} query={query} searching={chats.searching} />
          ) : (
            groups.map((group) => (
              <div key={group.kind} role="group" aria-label={group.title} className="pb-1">
                <div className="px-2.5 pb-1 pt-2 text-[11px] font-medium text-[var(--text-muted)]">
                  {group.title}
                  {scope === "all" && query.trim() && group.total && (
                    <span className="ml-2 font-normal">
                      {PER_KIND_ALL} of {group.total}
                    </span>
                  )}
                </div>
                {group.rows.map((row) => {
                  const mine = rowAt++;
                  return (
                    <PaletteRow
                      key={row.item.id}
                      id={`palette-${row.item.id}`}
                      row={row}
                      active={mine === at}
                      onHover={() => setIndex(mine)}
                      onPick={() => run(row, false)}
                    />
                  );
                })}
              </div>
            ))
          )}
        </div>
        <PaletteFooter current={current?.item} />
      </div>
    </Modal>
  );
}
