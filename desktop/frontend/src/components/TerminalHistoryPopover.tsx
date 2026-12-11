import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  clearHistory,
  deleteFolder,
  deleteMessage,
  listFolders,
  queryHistory,
  toggleFavorite,
  COLLECTION_ALL,
  COLLECTION_DRAFTS,
  COLLECTION_FAVORITES,
  COLLECTION_SCHEDULED,
  FOLDERS_KEY,
  HISTORY_PAGE_SIZE,
  MESSAGE_HISTORY_KEY,
  type Folder,
  type HistoryCursor,
  type HistoryFilter,
  type HistoryMessage,
  type HistoryScope,
} from "../store/messageHistory";
import { peerSlugOf } from "../peer/markers";
import { useAppStore } from "../store/app";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { relativeTime } from "../relativeTime";
import { isImagePath, splitByImageTokens } from "./composerEditor";
import { FolderIcon, HistoryIcon, PlusIcon, SearchIcon, SendIcon, SquarePenIcon, StarIcon, TrashIcon, XIcon } from "./icons";
import { MessageFolderMenu } from "./MessageFolderMenu";
import { MessageFileChip } from "./MessageFileChip";
import { MessageImageChip } from "./MessageImageChip";
import { NewFolderInput } from "./NewFolderInput";
import { ScheduledPromptList } from "./ScheduledPromptList";
import { AlarmClock, BookmarkPlus } from "lucide-react";
import { useCommandsOpen } from "../store/commandsOpen";
import { useSendLater } from "../store/sendLater";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { Kbd } from "./ui/Kbd";
import { enterHint } from "../shortcutHints";

interface TerminalHistoryPopoverProps {
  containerRef: RefObject<HTMLDivElement | null>;
  style: CSSProperties | undefined;
  terminalId: string;
  projectName: string;
  terminalLabel: string;
  onPick: (text: string, images: Record<string, string>) => void;
  // When set, each row gains a one-click "send to terminal" action.
  onSend?: (text: string, images: Record<string, string>) => void;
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
  const [scope, setScope] = useState<HistoryScope>("project");
  const [collection, setCollection] = useState(initialCollection);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [confirmingFolderDelete, setConfirmingFolderDelete] = useState<Folder | null>(null);
  const [folderMenu, setFolderMenu] = useState<{ message: HistoryMessage; anchor: DOMRect } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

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

  const query = useInfiniteQuery({
    queryKey: [MESSAGE_HISTORY_KEY, filter],
    queryFn: ({ pageParam }) => queryHistory(filter, pageParam),
    enabled: collection !== COLLECTION_SCHEDULED,
    initialPageParam: null as HistoryCursor | null,
    getNextPageParam: (last) => {
      if (last.length !== HISTORY_PAGE_SIZE) return undefined;
      const { at, seq, machine } = last[last.length - 1];
      return { at, seq, machine };
    },
    // Collect abandoned search/scope permutations quickly instead of the 5-min default.
    gcTime: 60_000,
  });

  const items = useMemo(() => query.data?.pages.flat() ?? [], [query.data]);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 48,
    overscan: 8,
  });
  const virtualItems = virtualizer.getVirtualItems();

  // Load the next page when the last row scrolls into view.
  const last = virtualItems[virtualItems.length - 1];
  useEffect(() => {
    if (last && last.index >= items.length - 1 && query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  }, [last, items.length, query.hasNextPage, query.isFetchingNextPage, query.fetchNextPage]);

  // Picking a collection resets the scope to that collection's default: the
  // unfiltered "All" view opens on the current project, while the curated
  // collections (Favorites, Drafts, folders) open across all projects. The user
  // can still flip the toggle either way afterward.
  const selectCollection = (next: string) => {
    setCollection(next);
    setScope(next === COLLECTION_ALL ? "project" : "all");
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

  const emptyState: EmptyStateProps = search.trim()
    ? {
        icon: <SearchIcon />,
        title: "No matching messages",
        hint: `Nothing matches “${search.trim()}”. Try a different search.`,
      }
    : collection === COLLECTION_FAVORITES
      ? {
          icon: <StarIcon />,
          title: "No favorites yet",
          hint: "Hover a message and click the star to keep it here.",
        }
      : collection === COLLECTION_DRAFTS
        ? {
            icon: <SquarePenIcon />,
            title: "No drafts yet",
            hint: (
              <>
                Write a prompt in the composer and press <Kbd>{enterHint({ meta: true })}</Kbd> to save it here for later
                instead of sending it.
              </>
            ),
          }
        : collection !== COLLECTION_ALL
          ? {
              icon: <FolderIcon />,
              title: "Folder is empty",
              hint: "Hover a message and use the folder button to file it here.",
            }
          : {
              icon: <HistoryIcon />,
              title: "Nothing sent yet",
              hint: "Prompts you send from the composer will show up here.",
            };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Message history"
      data-history-overlay
      style={style}
      className="z-[9999] flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-[0_16px_48px_-12px_rgba(0,0,0,0.55)]"
    >
      <div className="flex items-center gap-2.5 px-3.5 py-3">
        <span className="text-[var(--text-muted)]">
          <SearchIcon />
        </span>
        <input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search history"
          spellCheck={false}
          autoFocus
          className="w-full bg-transparent text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
      </div>

      <div className="flex items-center gap-2 px-3.5 pb-2.5">
        <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-[var(--border)] p-0.5">
          <ScopeTab active={scope === "project"} onClick={() => setScope("project")}>
            This project
          </ScopeTab>
          <ScopeTab active={scope === "all"} onClick={() => setScope("all")}>
            All projects
          </ScopeTab>
        </div>

        <CollectionBar
          collection={collection}
          scheduledCount={scheduled ? scheduledCount : null}
          folders={folders}
          onSelect={selectCollection}
          onDeleteFolder={setConfirmingFolderDelete}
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

      <div ref={scrollRef} data-history-scroll className="min-h-0 flex-1 overflow-y-auto border-t border-[var(--border)] p-1.5">
        {collection === COLLECTION_SCHEDULED ? (
          <ScheduledPromptList
            scope={scope}
            projectName={projectName}
            search={search.trim()}
            fromHistoryKey={terminalId}
            onLeave={() => onClose?.()}
          />
        ) : items.length === 0 ? (
          query.isLoading ? (
            <div className="px-3 py-10 text-center text-xs text-[var(--text-muted)]">Loading…</div>
          ) : (
            <EmptyState {...emptyState} />
          )
        ) : (
          <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
            {virtualItems.map((vi) => {
              const message = items[vi.index];
              return (
                <div
                  key={message.id}
                  data-index={vi.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${vi.start}px)`,
                  }}
                >
                  <HistoryRow
                    message={message}
                    source={scope === "all" ? "full" : "terminal"}
                    onPick={onPick}
                    onSend={onSend}
                    onOpenFolderMenu={openFolderMenu}
                    onSaveAsCommand={saveAsCommand}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {folderMenu && (
        <MessageFolderMenu
          anchor={folderMenu.anchor}
          message={folderMenu.message}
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

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  hint: ReactNode;
}

function EmptyState({ icon, title, hint }: EmptyStateProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 px-6 py-9 text-center">
      <span className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-muted)] [&>svg]:h-4 [&>svg]:w-4">
        {icon}
      </span>
      <span className="text-xs font-medium text-[var(--text-secondary)]">{title}</span>
      <span className="max-w-[300px] text-[11px] leading-relaxed text-[var(--text-muted)]">{hint}</span>
    </div>
  );
}

function CollectionBar({
  collection,
  scheduledCount,
  folders,
  onSelect,
  onDeleteFolder,
}: {
  collection: string;
  // Null when the Scheduled collection isn't offered here.
  scheduledCount: number | null;
  folders: Folder[];
  onSelect: (c: string) => void;
  onDeleteFolder: (folder: Folder) => void;
}) {
  const [creating, setCreating] = useState(false);

  return (
    <div className="flex min-w-0 items-center gap-1">
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
        <Chip active={collection === COLLECTION_ALL} onClick={() => onSelect(COLLECTION_ALL)} icon={<HistoryIcon />}>
          All
        </Chip>
        <Chip
          active={collection === COLLECTION_FAVORITES}
          onClick={() => onSelect(COLLECTION_FAVORITES)}
          icon={<StarIcon filled={collection === COLLECTION_FAVORITES} />}
        >
          Favorites
        </Chip>
        <Chip
          active={collection === COLLECTION_DRAFTS}
          onClick={() => onSelect(COLLECTION_DRAFTS)}
          icon={<SquarePenIcon />}
        >
          Drafts
        </Chip>
        {scheduledCount !== null && (
        <Chip
          active={collection === COLLECTION_SCHEDULED}
          onClick={() => onSelect(COLLECTION_SCHEDULED)}
          icon={<AlarmClock strokeWidth={1.75} />}
          count={scheduledCount}
        >
          Scheduled
        </Chip>
        )}
        {folders.map((f) => (
          <Chip
            key={f.id}
            active={collection === f.id}
            onClick={() => onSelect(f.id)}
            icon={<FolderIcon />}
            count={f.count}
            onDelete={() => onDeleteFolder(f)}
          >
            {f.name}
          </Chip>
        ))}
      </div>
      {creating ? (
        <NewFolderInput
          className="h-[26px] w-28 shrink-0 rounded-lg border border-[var(--border)] bg-transparent px-2.5 text-[11px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          onCreated={(folder) => {
            setCreating(false);
            onSelect(folder.id);
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setCreating(true)}
          title="New folder"
          className="flex h-[26px] shrink-0 items-center justify-center rounded-lg px-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] [&>svg]:h-3.5 [&>svg]:w-3.5"
        >
          <PlusIcon />
        </button>
      )}
    </div>
  );
}

// A filter pill. Folders (onDelete) show a count and swap their leading icon
// to a delete button on hover; the rest are plain pills (All / Favorites).
function Chip({
  active,
  onClick,
  icon,
  count,
  onDelete,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon?: ReactNode;
  count?: number;
  onDelete?: () => void;
  children: ReactNode;
}) {
  const tone = active
    ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
    : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]";
  const text = (
    <>
      <span className="max-w-[140px] truncate">{children}</span>
      {count !== undefined && count > 0 && (
        <span className="text-[10px] tabular-nums opacity-60">{count}</span>
      )}
    </>
  );
  const label = (
    <>
      {icon}
      {text}
    </>
  );
  if (!onDelete) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`flex h-[26px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium transition-colors [&>svg]:h-3 [&>svg]:w-3 ${tone}`}
      >
        {label}
      </button>
    );
  }
  return (
    <div
      className={`group flex h-[26px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium transition-colors ${tone}`}
    >
      <span className="relative flex h-3 w-3 shrink-0 items-center justify-center">
        <span className="flex transition-opacity group-hover:opacity-0 [&>svg]:h-3 [&>svg]:w-3">{icon}</span>
        <button
          type="button"
          onClick={onDelete}
          title="Delete folder"
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity hover:text-[var(--accent-red)] group-hover:pointer-events-auto group-hover:opacity-100 [&>svg]:h-3 [&>svg]:w-3"
        >
          <XIcon />
        </button>
      </span>
      <button type="button" onClick={onClick} className="flex items-center gap-1.5">
        {text}
      </button>
    </div>
  );
}

// A two-state scope switch — the "where" axis, visually distinct from the
// collection chips (the "what" axis) so the two never read as one filter set.
function ScopeTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-5 items-center rounded-md px-2.5 text-[11px] font-medium transition-colors ${
        active
          ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
          : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
      }`}
    >
      {children}
    </button>
  );
}

// Renders real "[Image #N]" tokens (those with a mapped path) as compact chips
// matching the composer — an image avatar for an image, a file glyph + basename
// for any other attachment; a token the user typed literally (no mapped path)
// stays text, mirroring how loadFromHistory rebuilds the field.
function MessageText({
  text,
  images,
  slug,
}: {
  text: string;
  images: Record<string, string>;
  slug: string | null;
}) {
  // Images are numbered by position, like the composer labels them.
  let imageNumber = 0;
  return (
    <>
      {splitByImageTokens(text).map((seg, i) => {
        if (seg.image === null || !images[seg.image]) return <span key={i}>{seg.text}</span>;
        const path = images[seg.image];
        return isImagePath(path) ? (
          <MessageImageChip key={i} index={++imageNumber} path={path} slug={slug} />
        ) : (
          <MessageFileChip key={i} path={path} />
        );
      })}
    </>
  );
}

// Memoized so unrelated popover state (search, folder menu, confirm-clear)
// doesn't re-render every visible row; props are stable per message.
const HistoryRow = memo(function HistoryRow({
  message,
  source,
  onPick,
  onSend,
  onOpenFolderMenu,
  onSaveAsCommand,
}: {
  message: HistoryMessage;
  source: "terminal" | "full";
  onPick: (text: string, images: Record<string, string>) => void;
  onSend?: (text: string, images: Record<string, string>) => void;
  onOpenFolderMenu: (message: HistoryMessage, anchor: DOMRect) => void;
  onSaveAsCommand: (text: string) => void;
}) {
  const project = useAppStore((s) =>
    source === "full" ? displayNameForProjectName(message.projectName, s.projects) : "",
  );
  return (
    <div className="group relative flex items-start gap-2 rounded-lg pl-2.5 pr-2 transition-colors hover:bg-[var(--bg-hover)]">
      <button
        type="button"
        onClick={() => onPick(message.text, message.images)}
        className="flex min-w-0 flex-1 flex-col gap-0.5 py-1.5 text-left"
      >
        <span className="line-clamp-2 whitespace-pre-wrap break-words text-[13px] leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]">
          {message.isDraft && (
            <span className="mr-1.5 rounded bg-[var(--accent-blue)]/15 px-1 py-px align-[1px] text-[9px] font-semibold uppercase tracking-wide text-[var(--accent-blue)]">
              Draft
            </span>
          )}
          {/* A message sent to a peer project carries host paths; its slug routes
              their thumbnails back to the machine they live on. */}
          <MessageText
            text={message.text}
            images={message.images}
            slug={peerSlugOf(message.projectName)}
          />
        </span>
        <span className="truncate text-[10px] text-[var(--text-muted)]">
          {[message.machineName, project, message.terminalLabel]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </button>

      {/* Rest state: persistent folder/star status glyphs + timestamp, top-aligned
          to the first line so time never floats mid-row on a 2-line message. Stays
          in flow (only opacity toggles) so the body's flex width is identical
          whether hovered or not — no reflow. */}
      <div className="pointer-events-none flex shrink-0 items-center gap-1.5 pt-2 transition-opacity group-hover:opacity-0">
        {message.folderId && (
          <span className="text-[var(--accent-blue)] [&>svg]:h-3 [&>svg]:w-3">
            <FolderIcon />
          </span>
        )}
        {message.favorite && (
          <span className="text-amber-400">
            <StarIcon filled size={12} />
          </span>
        )}
        <span className="text-[10px] leading-none tabular-nums text-[var(--text-muted)]">
          {relativeTime(Math.floor(message.at / 1000))}
        </span>
      </div>

      {/* Hover state: the action toolbar overlays the right edge — absolute, so it
          reserves no width and causes no reflow. A left gradient dissolves long
          text sliding under it; both the fade and the strip reference --bg-hover
          (the row's own hover tint) so the seam vanishes in light + dark. The
          container is pointer-events-none; only the buttons re-enable hits on
          hover, so at rest clicks fall straight through to the row body (onPick). */}
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center opacity-0 transition-opacity group-hover:opacity-100">
        <div className="h-full w-10 bg-gradient-to-l from-[var(--bg-hover)] to-transparent" />
        <div className="flex h-full items-center gap-0.5 bg-[var(--bg-hover)] pr-2">
          {onSend && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSend(message.text, message.images);
              }}
              title="Send to terminal"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--accent-blue)]/15 hover:text-[var(--accent-blue)] group-hover:pointer-events-auto [&>svg]:h-3.5 [&>svg]:w-3.5"
            >
              <SendIcon />
            </button>
          )}
          {/* Folders are each computer's own. */}
          {!message.machine && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenFolderMenu(message, e.currentTarget.getBoundingClientRect());
              }}
              title="Move to folder"
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors group-hover:pointer-events-auto ${
                message.folderId
                  ? "text-[var(--accent-blue)] hover:bg-[var(--accent-blue)]/15"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--text-secondary)]"
              }`}
            >
              <FolderIcon />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSaveAsCommand(message.text);
            }}
            title="Save as skill"
            aria-label="Save as skill"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--accent-cyan)] group-hover:pointer-events-auto"
          >
            <BookmarkPlus size={13} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(message.id);
            }}
            aria-pressed={message.favorite}
            title={message.favorite ? "Remove favorite" : "Mark as favorite"}
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors group-hover:pointer-events-auto ${
              message.favorite
                ? "text-amber-400 hover:bg-amber-400/15"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--text-secondary)]"
            }`}
          >
            <StarIcon filled={message.favorite} size={13} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteMessage(message.id);
            }}
            title="Delete message"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--accent-red)]/10 hover:text-[var(--accent-red)] group-hover:pointer-events-auto"
          >
            <TrashIcon size={13} />
          </button>
        </div>
      </div>
    </div>
  );
});
