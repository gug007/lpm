import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageSquare } from "lucide-react";
import { toast } from "../notifications/toast";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  NotesCreateChat,
  NotesDeleteChat,
  NotesEditMessage,
  NotesListChats,
  NotesListMessages,
  NotesRenameChat,
  NotesSearch,
  NotesSetChatPinned,
} from "../../bridge/commands";
import { pointInBox, registerFileDropHandler } from "../fileDrop";
import { notes } from "../../bridge/models";
import { addNoteDraftFiles, dropNoteDraft, loadNoteDrafts, useDraftChats } from "../store/noteDrafts";
import { SearchIcon } from "./icons";
import { ChatList } from "./ChatList";
import { BTN_SECONDARY } from "./ui/buttons";
import { EmptyState } from "./ui/EmptyState";
import { SUBPAGE_COLUMN } from "./project-detail/ProjectSubpage";
import { NoteRow } from "./notes/NoteRow";
import { NotesChatSwitcher } from "./notes/NotesChatSwitcher";
import { NotesComposer } from "./notes/NotesComposer";
import { NotesDaySeparator } from "./notes/NotesDaySeparator";
import { NotesSearchBar } from "./notes/NotesSearchBar";
import { NotesSearchResults } from "./notes/NotesSearchResults";
import { NotesUnavailable } from "./notes/NotesUnavailable";
import { bumpChat, pinChat, sortChats } from "./notes/chatOrder";
import { readFiles, readPaths } from "./notes/draftFiles";
import { deleteNoteLater, forgetDeletedNotes, useDeletedNoteIds } from "./notes/noteDeletes";
import { buildDayGroups } from "./notes/notesFormat";
import { buildHighlighter } from "./notes/notesHighlight";
import { chatsKey, dropDeletedNote, messagesKey, searchKey, type NotesPages } from "./notes/notesQueries";
import { useSendNote } from "./notes/useSendNote";

const PAGE_SIZE = 50;

interface NotesViewProps {
  projectName: string;
  visible: boolean;
}

export function activeChatStorageKey(projectName: string) {
  return `notes:activeChat:${projectName}`;
}

// Single user-wide preference — not per-project. Sidebar collapse is a
// personal layout choice, not a workspace attribute.
const SIDEBAR_COLLAPSED_KEY = "notes:sidebarCollapsed";

// Memoised: the tab stays mounted while hidden, under a pane that re-renders
// with every change to the project's tabs.
export const NotesView = memo(function NotesView({ projectName, visible }: NotesViewProps) {
  const qc = useQueryClient();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [pickedChatID, setActiveChatID] = useState<string | null>(() =>
    window.localStorage.getItem(activeChatStorageKey(projectName)),
  );
  // A tab remounted in the background (its pane split) waits to be looked at
  // before it draws its notes, which each load their attachments.
  const [shown, setShown] = useState(visible);
  if (visible && !shown) setShown(true);
  // null = user hasn't explicitly chosen yet, so fall back to the
  // chat-count heuristic (collapsed when there's fewer than 2 chats).
  const [sidebarPref, setSidebarPref] = useState<boolean | null>(() => {
    const stored = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
    return stored === null ? null : stored === "1";
  });
  const setSidebarCollapsed = useCallback((v: boolean) => {
    setSidebarPref(v);
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, v ? "1" : "0");
  }, []);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const debouncedSearch = useDebounced(searchText, 180);
  const trimmedSearch = debouncedSearch.trim();
  const searchTokens = useMemo(
    () => (trimmedSearch ? trimmedSearch.split(/\s+/).filter(Boolean) : []),
    [trimmedSearch],
  );
  // Compile once per token set — otherwise highlightTokens would build a
  // fresh regex per hit on every render of the results list.
  const highlighter = useMemo(() => buildHighlighter(searchTokens), [searchTokens]);
  // "Search mode" — swaps the message list for the results panel — is active
  // only when the bar is open AND the user has typed something. Opening the
  // bar with an empty field keeps the messages visible.
  const searchOn = searchOpen && searchText.trim().length > 0;

  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchText("");
  }, []);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  const [highlightID, setHighlightID] = useState<string | null>(null);
  const pendingJumpRef = useRef<{ chatID: string; messageID: string } | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  // While true, any layout/resize of the list pins scroll to bottom — covers
  // async image decodes growing content after the initial scroll. Cleared
  // when the user scrolls away from the bottom.
  const pinToBottomRef = useRef(false);

  const chatsQuery = useQuery({
    queryKey: chatsKey(projectName),
    // A project's first open makes its "General" chat here, so every Notes tab
    // of the project shares the one request.
    queryFn: async () => {
      const listed = (await NotesListChats(projectName)) ?? [];
      return listed.length > 0 ? listed : [await NotesCreateChat(projectName, "General")];
    },
    enabled: visible,
    staleTime: 60_000,
  });
  const chats = useMemo<notes.Chat[]>(
    () => chatsQuery.data ?? [],
    [chatsQuery.data],
  );

  // The first chat stands in when the picked one no longer exists (deleted
  // elsewhere, or first ever load for this project).
  const activeChatID =
    chats.length === 0 || chats.some((c) => c.id === pickedChatID) ? pickedChatID : chats[0].id;

  useEffect(() => {
    if (activeChatID) {
      window.localStorage.setItem(
        activeChatStorageKey(projectName),
        activeChatID,
      );
    }
  }, [activeChatID, projectName]);

  const query = useInfiniteQuery({
    queryKey: messagesKey(projectName, activeChatID ?? ""),
    queryFn: async ({ pageParam }) => {
      if (!activeChatID) return [];
      return (
        (await NotesListMessages(
          projectName,
          activeChatID,
          PAGE_SIZE,
          pageParam,
        )) ?? []
      );
    },
    initialPageParam: "",
    getNextPageParam: (last) =>
      last.length === PAGE_SIZE ? last[last.length - 1].id : undefined,
    enabled: visible && !!activeChatID,
  });

  // Out of sight here while their message still offers Undo.
  const deletedIDs = useDeletedNoteIds(projectName);
  const draftChats = useDraftChats(projectName);

  // The API returns newest-first; flatten pages so the whole buffer stays
  // newest-first. Rendering handles the oldest-first pass.
  const messages = useMemo<notes.Message[]>(
    () => query.data?.pages.flat().filter((m) => !deletedIDs.has(m.id)) ?? [],
    [query.data, deletedIDs],
  );
  const groups = useMemo(() => buildDayGroups(messages), [messages]);

  const searchQuery = useQuery({
    queryKey: searchKey(projectName, trimmedSearch),
    queryFn: async () => (await NotesSearch(projectName, trimmedSearch, 50)) ?? [],
    // Gate on the debounced value so a mid-typing render doesn't fire an
    // empty-query request before the user has settled.
    enabled: visible && trimmedSearch.length > 0,
    // Notes change between two searches for the same words, here or on a phone.
    staleTime: 0,
  });
  const hits = useMemo<notes.SearchHit[]>(
    () => searchQuery.data?.filter((hit: notes.SearchHit) => !deletedIDs.has(hit.id)) ?? [],
    [searchQuery.data, deletedIDs],
  );

  // Fresh landing on a chat should scroll to bottom regardless of whether
  // data is cached with 1 or N pages. User scrolling up clears the pin via
  // handleScroll; sending a new message re-pins via addMutation.onSuccess.
  useEffect(() => {
    pinToBottomRef.current = true;
  }, [activeChatID]);

  useEffect(() => {
    const el = listRef.current;
    if (el && pinToBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // Separately observe the current children so late image decodes (which
  // grow scrollHeight after layout) re-pin. Rebuilds only on chat switch —
  // new messages are handled by the effect above.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const scrollDown = () => {
      if (pinToBottomRef.current) el.scrollTop = el.scrollHeight;
    };
    const observer = new ResizeObserver(scrollDown);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [activeChatID]);

  useEffect(() => {
    if (visible) textareaRef.current?.focus();
  }, [visible]);

  const { isSuccess: opened } = chatsQuery;
  useEffect(() => {
    if (visible && opened) void loadNoteDrafts(projectName);
  }, [visible, opened, projectName]);

  const { hasNextPage, isFetchingNextPage, fetchNextPage, isFetching } = query;
  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 16;
      if (!nearBottom) pinToBottomRef.current = false;
      if (el.scrollTop < 80 && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    },
    [hasNextPage, isFetchingNextPage, fetchNextPage],
  );

  const jumpToMessage = useCallback((hit: notes.SearchHit) => {
    pendingJumpRef.current = { chatID: hit.chatId, messageID: hit.id };
    setHighlightID(hit.id);
    setSearchOpen(false);
    setSearchText("");
    setActiveChatID(hit.chatId);
  }, []);

  // Gated on !searchOn so the list is mounted when we try to scroll the
  // target into view — the results panel hides the list via `hidden`.
  useEffect(() => {
    const jump = pendingJumpRef.current;
    if (!jump) return;
    if (searchOn) return;
    if (activeChatID !== jump.chatID) return;
    if (isFetching) return;
    const found = messages.some((m) => m.id === jump.messageID);
    if (found) {
      pendingJumpRef.current = null;
      pinToBottomRef.current = false;
      requestAnimationFrame(() => {
        const el = listRef.current?.querySelector<HTMLElement>(
          `[data-msg-id="${jump.messageID}"]`,
        );
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      const h = window.setTimeout(() => setHighlightID(null), 1800);
      return () => window.clearTimeout(h);
    }
    if (hasNextPage) {
      fetchNextPage();
      return;
    }
    pendingJumpRef.current = null;
    setHighlightID((prev) => (prev === null ? prev : null));
  }, [searchOn, activeChatID, messages, isFetching, hasNextPage, fetchNextPage]);

  // The chat is the one on screen as the files are picked, not once they are read.
  const addFiles = useCallback(
    async (chatID: string, files: FileList | File[]) =>
      addNoteDraftFiles(projectName, chatID, await readFiles(files)),
    [projectName],
  );

  useEffect(() => {
    if (!visible) return;
    return registerFileDropHandler("notes", (x, y, paths) => {
      if (!pointInBox(rootRef.current, x, y)) return false;
      // No chat selected → nothing to attach to. Consume the drop so it
      // doesn't cascade to another handler with the wrong target.
      if (!activeChatID) return true;
      void readPaths(paths).then((files) => addNoteDraftFiles(projectName, activeChatID, files));
      return true;
    });
  }, [visible, projectName, activeChatID]);

  const sendNote = useSendNote(
    projectName,
    useCallback(() => {
      pinToBottomRef.current = true;
    }, []),
  );

  const editMutation = useMutation({
    // chatID rides the input so onSuccess doesn't depend on a closure that
    // may have rotated (user switched chats before the response landed).
    mutationFn: async (input: { id: string; chatID: string; text: string }) => {
      await NotesEditMessage(projectName, input.id, input.text);
      return input;
    },
    onSuccess: ({ id, chatID, text }) => {
      const ts = Date.now();
      qc.setQueryData<NotesPages>(messagesKey(projectName, chatID), (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          pages: prev.pages.map((page) =>
            page.map((m) =>
              m.id === id
                ? notes.Message.createFrom({ ...m, text, editedAt: ts })
                : m,
            ),
          ),
        };
      });
      // Mirror the store's chat recency bump so the sidebar re-sorts.
      qc.setQueryData<notes.Chat[]>(chatsKey(projectName), (prev) => prev && bumpChat(prev, chatID, ts));
    },
    onError: (err) => toast.error(`Edit: ${err}`),
  });

  const createChatMutation = useMutation({
    mutationFn: async (title: string) => NotesCreateChat(projectName, title),
    onSuccess: (chat) => {
      qc.setQueryData<notes.Chat[]>(chatsKey(projectName), (prev) => sortChats([chat, ...(prev ?? [])]));
      setActiveChatID(chat.id);
    },
    onError: (err) => toast.error(`New chat: ${err}`),
  });

  // The chat list stays in reach beside open search results.
  const refreshSearch = () => void qc.invalidateQueries({ queryKey: ["notes", projectName, "search"] });

  const renameChatMutation = useMutation({
    mutationFn: async (input: { id: string; title: string }) => {
      await NotesRenameChat(projectName, input.id, input.title);
      return input;
    },
    onSuccess: ({ id, title }) => {
      qc.setQueryData<notes.Chat[]>(chatsKey(projectName), (prev) =>
        prev?.map((c) =>
          c.id === id ? notes.Chat.createFrom({ ...c, title }) : c,
        ),
      );
      refreshSearch();
    },
    onError: (err) => toast.error(`Rename: ${err}`),
  });

  const pinChatMutation = useMutation({
    mutationFn: async (input: { id: string; pinned: boolean }) => {
      await NotesSetChatPinned(projectName, input.id, input.pinned);
      return input;
    },
    onSuccess: ({ id, pinned }) => {
      qc.setQueryData<notes.Chat[]>(chatsKey(projectName), (prev) => prev && pinChat(prev, id, pinned));
    },
    onError: (err) => toast.error(`Pin: ${err}`),
  });

  const deleteChatMutation = useMutation({
    mutationFn: async (id: string) => {
      await NotesDeleteChat(projectName, id);
      return id;
    },
    onSuccess: (id) => {
      qc.setQueryData<notes.Chat[]>(chatsKey(projectName), (prev) =>
        prev?.filter((c) => c.id !== id),
      );
      qc.removeQueries({ queryKey: messagesKey(projectName, id) });
      forgetDeletedNotes(projectName, id);
      dropNoteDraft(projectName, id);
      if (activeChatID === id) setActiveChatID(null);
      refreshSearch();
    },
    onError: (err) => toast.error(`Delete chat: ${err}`),
  });

  // Stable message-row callbacks so NoteRow's memo holds when NotesView
  // re-renders. chatID comes from the message, not the active selection, so
  // edits/deletes land in the correct chat even if the user switches mid-flight.
  const editMessage = editMutation.mutate;
  const handleSaveMessage = useCallback(
    (id: string, chatID: string, text: string) => editMessage({ id, chatID, text }),
    [editMessage],
  );
  const handleDeleteMessage = useCallback(
    (id: string, chatID: string) =>
      deleteNoteLater({ id, project: projectName, chatID }, () => dropDeletedNote(qc, projectName, chatID, id)),
    [qc, projectName],
  );

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!activeChatID) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === "file") {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      void addFiles(activeChatID, files);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activeChatID) return;
    if (e.dataTransfer?.files?.length) void addFiles(activeChatID, e.dataTransfer.files);
  };

  const isEmpty =
    !query.isPending && activeChatID !== null && messages.length === 0;
  const activeChat = activeChatID
    ? chats.find((c) => c.id === activeChatID)
    : null;
  const composerPlaceholder = activeChat ? "Write a note…" : "Pick a chat…";
  // With no explicit pref, default to collapsed when there's nothing to
  // navigate to (fewer than 2 chats).
  const effectiveCollapsed = sidebarPref ?? chats.length < 2;
  const createChat = () => createChatMutation.mutate("New chat");

  // The chat list's stand-in: always while the list is collapsed, and in a pane
  // too narrow to hold the list beside the notes.
  const chatBar = chats.length > 0 && (
    <div className={`flex shrink-0 items-center justify-end gap-2 pt-3 ${effectiveCollapsed ? "" : "@min-[36rem]/notes:hidden"}`}>
      <button type="button" onClick={openSearch} className={`${BTN_SECONDARY} flex items-center gap-1.5`}>
        <SearchIcon />
        Search
      </button>
      <NotesChatSwitcher
        chats={chats}
        activeId={activeChatID}
        drafts={draftChats}
        onSelect={setActiveChatID}
        onCreate={createChat}
        onShowList={() => setSidebarCollapsed(false)}
      />
    </div>
  );

  const composer = (
    <NotesComposer
      projectName={projectName}
      chatID={activeChatID}
      textareaRef={textareaRef}
      fileInputRef={fileInputRef}
      onAddFiles={(files) => activeChatID && void addFiles(activeChatID, files)}
      onPaste={handlePaste}
      onSend={() => activeChatID && void sendNote(activeChatID)}
      placeholder={composerPlaceholder}
    />
  );

  return (
    <div
      ref={rootRef}
      className="@container/notes flex min-h-0 flex-1 flex-col bg-[var(--bg-primary)]"
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDrop={handleDrop}
    >
      <div className={`${SUBPAGE_COLUMN} flex min-h-0 flex-1 gap-4`}>
        {!effectiveCollapsed && chats.length > 0 && (
          <ChatList
            chats={chats}
            activeId={activeChatID}
            drafts={draftChats}
            onSelect={setActiveChatID}
            onCreate={createChat}
            onSearch={openSearch}
            onRename={(id, title) => renameChatMutation.mutate({ id, title })}
            onPin={(id, pinned) => pinChatMutation.mutate({ id, pinned })}
            onDelete={(id) => deleteChatMutation.mutate(id)}
            onCollapse={() => setSidebarCollapsed(true)}
            canDelete={chats.length > 1}
          />
        )}

        <div className="relative flex min-w-0 flex-1 flex-col">
          {chatBar}
          {searchOpen && (
            <NotesSearchBar
              inputRef={searchInputRef}
              value={searchText}
              onChange={setSearchText}
              onClose={closeSearch}
            />
          )}
          {searchOn && (
            <NotesSearchResults
              query={trimmedSearch}
              hits={hits}
              pending={searchQuery.isPending}
              error={searchQuery.isError ? searchQuery.error : null}
              highlighter={highlighter}
              onPick={jumpToMessage}
            />
          )}
          <div
            ref={listRef}
            onScroll={handleScroll}
            className={`-mx-3 flex min-h-0 flex-1 flex-col overflow-y-auto pb-3 pt-3 ${searchOn ? "hidden" : ""}`}
          >
            {chatsQuery.isError ? (
              <NotesUnavailable error={chatsQuery.error} />
            ) : isEmpty ? (
              <div className="flex flex-1 items-center justify-center">
                <EmptyState
                  icon={<MessageSquare size={20} strokeWidth={1.8} />}
                  title="Knowledge you can't commit"
                  body="Credentials, commands, context, screenshots: the stuff you'd otherwise lose in a DM to yourself. End-to-end encrypted, and it never leaves this device."
                />
              </div>
            ) : (
              <div className="flex flex-col">
                {query.hasNextPage && (
                  <div className="mb-2 text-center text-[11px] text-[var(--text-muted)]">
                    {query.isFetchingNextPage ? "Loading older notes…" : "Scroll up for older notes"}
                  </div>
                )}
                {shown && groups.map(({ key, label, items }) => (
                  <div key={key}>
                    <NotesDaySeparator label={label} />
                    <div className="flex flex-col gap-0.5">
                      {items.map((m) => (
                        <NoteRow
                          key={m.id}
                          message={m}
                          projectName={projectName}
                          highlight={m.id === highlightID}
                          onSave={handleSaveMessage}
                          onDelete={handleDeleteMessage}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="pb-5 pt-2">{composer}</div>
        </div>
      </div>
    </div>
  );
});

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const h = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(h);
  }, [value, delayMs]);
  return debounced;
}
