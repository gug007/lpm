import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from "react";
import { useQuery } from "@tanstack/react-query";
import {
  clearHistory,
  deleteFolder,
  listFolders,
  toggleFavorite,
  COLLECTION_ALL,
  COLLECTION_SCHEDULED,
  FOLDERS_KEY,
  type Folder,
  type HistoryFilter,
  type HistoryMessage,
  type HistoryScope,
} from "../store/messageHistory";
import type { PromptTies } from "../store/composerDrafts";
import { useConfirmFlashFor } from "../hooks/useConfirmFlash";
import { deleteMessageWithUndo } from "../messageDelete";
import { openTab, useTabStays } from "../openLinks";
import { useAppStore } from "../store/app";
import { copyPrompt } from "./copyPrompt";
import { SearchIcon, TrashIcon } from "./icons";
import { HistoryCollectionBar } from "./messageHistory/HistoryCollectionBar";
import { HistoryKeyHints } from "./messageHistory/HistoryKeyHints";
import { HistoryList } from "./messageHistory/HistoryList";
import { HistoryNoMatches } from "./messageHistory/HistoryNoMatches";
import { HistoryNothing } from "./messageHistory/HistoryNothing";
import { HISTORY_LIST_ID, historyRowId } from "./messageHistory/historyRowId";
import { HistoryScopeTab } from "./messageHistory/HistoryScopeTab";
import { useHistoryCursor } from "./messageHistory/useHistoryCursor";
import { useHistoryKeys } from "./messageHistory/useHistoryKeys";
import { useHistoryPages } from "./messageHistory/useHistoryPages";
import { useHistoryReading } from "./messageHistory/useHistoryReading";
import { MessageFolderMenu } from "./MessageFolderMenu";
import { tabHomeName } from "./ProjectNameDisplay";
import { ScheduledPromptList } from "./ScheduledPromptList";
import { useCommandsOpen } from "../store/commandsOpen";
import { useSendLater } from "../store/sendLater";
import { ConfirmDialog } from "./ui/ConfirmDialog";

// What a message is taken out of history with: a draft stays that draft in the
// prompt it is opened in, until it's sent.
export type HistoryPick = (text: string, images: Record<string, string>, ties?: PromptTies) => void;

const tiesTo = (message: HistoryMessage): PromptTies | undefined =>
  message.isDraft ? { draftId: message.id } : undefined;

// Shorter than this the key hints would take a row's place.
const ROOM_FOR_HINTS = 260;

interface TerminalHistoryPopoverProps {
  containerRef: RefObject<HTMLDivElement | null>;
  style: CSSProperties | undefined;
  terminalId: string;
  projectName: string;
  terminalLabel: string;
  onPick: HistoryPick;
  // When set, each row gains a one-click "send to terminal" action.
  onSend?: HistoryPick;
  // Collection the popover opens on; defaults to the unfiltered "All" view.
  initialCollection?: string;
  // Close the popover: a scheduled prompt's Edit or New time moves on to the input.
  onClose?: () => void;
  // Whether to offer the Scheduled collection (terminal inputs only).
  scheduled?: boolean;
}

export function TerminalHistoryPopover({
  containerRef,
  style,
  terminalId,
  projectName,
  terminalLabel,
  onPick,
  onSend,
  initialCollection = COLLECTION_ALL,
  onClose,
  scheduled = false,
}: TerminalHistoryPopoverProps) {
  const [scope, setScope] = useState<HistoryScope>(initialCollection === COLLECTION_SCHEDULED ? "all" : "project");
  const [collection, setCollection] = useState(initialCollection);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [confirmingFolderDelete, setConfirmingFolderDelete] = useState<Folder | null>(null);
  const [folderMenu, setFolderMenu] = useState<{ message: HistoryMessage; anchor: DOMRect } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const folders = useQuery({ queryKey: [FOLDERS_KEY], queryFn: listFolders }).data ?? [];
  const scheduledCount = useSendLater((s) => s.items.length);

  // Debounce typing so we don't fire a query (and re-key the cache) per keystroke.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 180);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Every collection can be narrowed to this project or widened to all — the
  // scope toggle shows for all of them. Only the default differs (see
  // selectCollection): "All" opens project-scoped, the curated collections
  // (Favorites, Drafts, folders) open across every project.
  const filter: HistoryFilter = useMemo(
    () => ({ scope, terminalId, projectName, terminalLabel, collection, search: search.trim() }),
    [scope, terminalId, projectName, terminalLabel, collection, search],
  );

  const { query, items } = useHistoryPages(filter, collection !== COLLECTION_SCHEDULED);
  const cursor = useHistoryCursor(items, filter);
  const reading = useHistoryReading(cursor.message);
  const tabStays = useTabStays(cursor.message?.projectName ?? "", cursor.message?.terminalId ?? "");
  const [copiedId, flashCopied] = useConfirmFlashFor<string>();
  const { fetchNextPage } = query;
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage]);

  // Another search or tab starts at its top, where the highlight is.
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [filter]);

  // Picking a collection resets the scope to that collection's default: the
  // unfiltered "All" view opens on the current project, while the curated
  // collections (Favorites, Drafts, folders) open across all projects. The user
  // can still flip the toggle either way afterward.
  const selectCollection = (next: string) => {
    setCollection(next);
    setScope(next === COLLECTION_ALL ? "project" : "all");
    searchRef.current?.focus();
  };

  const pick = useCallback(
    (message: HistoryMessage) => onPick(message.text, message.images, tiesTo(message)),
    [onPick],
  );
  const send = useMemo(
    () => onSend && ((message: HistoryMessage) => onSend(message.text, message.images, tiesTo(message))),
    [onSend],
  );
  const remove = useCallback(
    (message: HistoryMessage) => {
      void deleteMessageWithUndo(message, scope);
      searchRef.current?.focus();
    },
    [scope],
  );
  const star = useCallback((message: HistoryMessage) => toggleFavorite(message, scope), [scope]);
  const copy = useCallback(
    async (message: HistoryMessage) => {
      if (await copyPrompt(message)) flashCopied(message.id);
    },
    [flashCopied],
  );
  const showTab = useCallback(
    ({ projectName, terminalId }: HistoryMessage) => {
      onClose?.();
      openTab(projectName, tabHomeName(projectName, useAppStore.getState().projects), terminalId);
    },
    [onClose],
  );
  const onShowTab = tabStays ? showTab : undefined;

  const onKeyDown = useHistoryKeys({
    searchRef,
    cursor,
    reading,
    settled: searchInput.trim() === filter.search && !query.isLoading,
    searchNow: () => setSearch(searchInput),
    onPick: pick,
    onCopy: copy,
    onShowTab,
    disabled: folderMenu !== null || confirmingClear || confirmingFolderDelete !== null,
  });

  // The field keeps the focus, and the keys with it, as the panel is clicked.
  const keepSearchFocused = (e: ReactMouseEvent) => {
    if (document.activeElement !== searchRef.current || e.target === scrollRef.current) return;
    if (!(e.target as Element).closest("input, textarea")) e.preventDefault();
  };

  const openFolderMenu = useCallback(
    (message: HistoryMessage, anchor: DOMRect) => setFolderMenu({ message, anchor }),
    [],
  );

  // A message worth keeping becomes an lpm command: the Commands tab opens on
  // a new command holding it.
  const saveAsCommand = useCallback(
    (text: string) => {
      onClose?.();
      useCommandsOpen.getState().request(projectName, text);
    },
    [onClose, projectName],
  );

  // Clear only removes transient history — favorited and foldered messages are
  // kept — so it's offered solely on the unfiltered "All" view. It clears this
  // computer's history; a connected computer's messages stay on it.
  const canClear =
    !search.trim() &&
    collection === COLLECTION_ALL &&
    items.some((m) => !m.machine && !m.favorite && !m.folderId && !m.isDraft);
  const othersKeep = items.some((m) => m.machine) ? " Connected computers keep their own history." : "";
  const clear = () => {
    clearHistory(filter);
    setConfirmingClear(false);
  };

  const listed = collection !== COLLECTION_SCHEDULED && items.length > 0;
  const roomy = typeof style?.maxHeight !== "number" || style.maxHeight >= ROOM_FOR_HINTS;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Message history"
      data-history-overlay
      onKeyDown={onKeyDown}
      onMouseDown={keepSearchFocused}
      style={style}
      className="z-[9999] flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-[0_16px_48px_-12px_rgba(0,0,0,0.55)]"
    >
      <div className="flex items-center gap-2.5 px-3.5 py-3">
        <span className="text-[var(--text-muted)]">
          <SearchIcon />
        </span>
        <input
          ref={searchRef}
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search history"
          aria-label="Search history"
          role="combobox"
          aria-haspopup="grid"
          aria-expanded={listed}
          aria-controls={listed ? HISTORY_LIST_ID : undefined}
          aria-activedescendant={listed && cursor.message ? historyRowId(cursor.message.id) : undefined}
          autoComplete="off"
          spellCheck={false}
          autoFocus
          className="w-full bg-transparent text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
      </div>

      <div className="flex items-center gap-2 px-3.5 pb-2.5">
        <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-[var(--border)] p-0.5">
          <HistoryScopeTab active={scope === "project"} onClick={() => setScope("project")}>
            This project
          </HistoryScopeTab>
          <HistoryScopeTab active={scope === "all"} onClick={() => setScope("all")}>
            All projects
          </HistoryScopeTab>
        </div>

        <HistoryCollectionBar
          collection={collection}
          scheduledCount={scheduled ? scheduledCount : null}
          folders={folders}
          onSelect={selectCollection}
          onDeleteFolder={setConfirmingFolderDelete}
          onFolderRenamed={() => searchRef.current?.focus()}
        />

        <div className="min-w-0 flex-1" />

        <span
          aria-hidden
          className={`h-4 w-px shrink-0 bg-[var(--border)] transition-opacity ${canClear ? "" : "opacity-0"}`}
        />
        <button
          type="button"
          onClick={() => setConfirmingClear(true)}
          disabled={!canClear}
          className="flex h-[26px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)] disabled:opacity-0 [&>svg]:h-3 [&>svg]:w-3"
        >
          <TrashIcon />
          Clear
        </button>
      </div>

      <div
        ref={scrollRef}
        data-history-scroll
        onWheel={cursor.follow}
        className="min-h-0 flex-1 overflow-y-auto border-t border-[var(--border)] p-1.5"
      >
        {collection === COLLECTION_SCHEDULED ? (
          <ScheduledPromptList
            scope={scope}
            projectName={projectName}
            search={search.trim()}
            fromHistoryKey={terminalId}
            onShowAll={() => setScope("all")}
            onLeave={() => onClose?.()}
          />
        ) : items.length === 0 ? (
          query.isLoading ? (
            <div className="px-3 py-10 text-center text-xs text-[var(--text-muted)]">Loading…</div>
          ) : filter.search ? (
            <HistoryNoMatches filter={filter} onShowAll={() => setScope("all")} />
          ) : (
            <HistoryNothing collection={collection} />
          )
        ) : (
          <HistoryList
            scrollRef={scrollRef}
            items={items}
            cursor={cursor}
            open={reading.open}
            copiedId={copiedId}
            hasMore={query.hasNextPage}
            loadingMore={query.isFetchingNextPage}
            onMore={loadMore}
            showProject={scope === "all"}
            search={filter.search}
            onPoint={cursor.point}
            onPick={pick}
            onSend={send}
            onCopy={copy}
            onOpenFolderMenu={openFolderMenu}
            onSaveAsCommand={saveAsCommand}
            onToggleFavorite={star}
            onDelete={remove}
            onShowTab={onShowTab}
            onShowWhole={reading.show}
            onCut={reading.report}
          />
        )}
      </div>
      {roomy && <HistoryKeyHints picks={listed} reading={reading} tab={tabStays} />}

      {folderMenu && (
        <MessageFolderMenu
          anchor={folderMenu.anchor}
          message={folderMenu.message}
          scope={scope}
          folders={folders}
          onClose={() => setFolderMenu(null)}
        />
      )}

      <ConfirmDialog
        open={confirmingClear}
        title="Clear history"
        body={
          (scope === "all"
            ? "This clears the message history for all projects. Favorites, drafts, and messages saved to folders are kept."
            : "This clears the message history for this project. Favorites, drafts, and messages saved to folders are kept.") +
          othersKeep
        }
        confirmLabel="Clear"
        variant="destructive"
        zIndexClassName="z-[10000]"
        onCancel={() => setConfirmingClear(false)}
        onConfirm={clear}
      />
      <ConfirmDialog
        open={confirmingFolderDelete !== null}
        title="Delete folder"
        body={
          <>
            Delete “{confirmingFolderDelete?.name}”? Messages in this folder will stay in history but
            will no longer be organized in a folder.
          </>
        }
        confirmLabel="Delete"
        variant="destructive"
        zIndexClassName="z-[10000]"
        onCancel={() => setConfirmingFolderDelete(null)}
        onConfirm={() => {
          if (!confirmingFolderDelete) return;
          deleteFolder(confirmingFolderDelete.id);
          if (collection === confirmingFolderDelete.id) selectCollection(COLLECTION_ALL);
          setConfirmingFolderDelete(null);
        }}
      />
    </div>
  );
}
