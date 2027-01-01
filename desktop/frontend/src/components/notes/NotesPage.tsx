import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { MessageSquare } from "lucide-react";
import type { notes } from "../../../bridge/models";
import { pointInBox, registerFileDropHandler } from "../../fileDrop";
import { useNarrowerThan } from "../../hooks/useNarrowerThan";
import { useAppStore } from "../../store/app";
import { addNoteDraftFiles, loadNoteDrafts, useDraftChats } from "../../store/noteDrafts";
import { noteTargets } from "../../store/noteTarget";
import { ChatList } from "../ChatList";
import { SearchIcon } from "../icons";
import { SUBPAGE_COLUMN } from "../project-detail/ProjectSubpage";
import { BTN_SECONDARY } from "../ui/buttons";
import { EmptyState } from "../ui/EmptyState";
import { useActiveChat } from "./activeChat";
import { readFiles, readPaths } from "./draftFiles";
import { NoteRow } from "./NoteRow";
import { NotesChatSwitcher } from "./NotesChatSwitcher";
import { NotesComposer } from "./NotesComposer";
import { NotesDaySeparator } from "./NotesDaySeparator";
import { NotesSearchBar } from "./NotesSearchBar";
import { NotesSearchResults } from "./NotesSearchResults";
import { NotesUnavailable } from "./NotesUnavailable";
import { buildDayGroups } from "./notesFormat";
import { SharedNotesChip } from "./SharedNotesChip";
import { useNoteMessages } from "./useNoteMessages";
import { useNotesChats } from "./useNotesChats";
import { useNotesScroll } from "./useNotesScroll";
import { useNotesSearch } from "./useNotesSearch";
import { useSendNote } from "./useSendNote";

// Narrower than this, the chat list has no room beside the notes.
const LIST_MIN_WIDTH = 576;

// Single user-wide preference, not per-project. Sidebar collapse is a
// personal layout choice, not a workspace attribute.
const SIDEBAR_COLLAPSED_KEY = "notes:sidebarCollapsed";

interface NotesPageProps {
  // Whose notes these are: the project itself, or a copy's original.
  project: string;
  // The tab's own project, whose to-dos a note is saved to.
  tabProject: string;
  // The original's name, on a copy.
  sharedWith: string;
  visible: boolean;
  focused: boolean;
}

export function NotesPage({ project, tabProject, sharedWith, visible, focused }: NotesPageProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const toNoteBox = useCallback(() => textareaRef.current?.focus(), []);
  const narrow = useNarrowerThan(rootRef, LIST_MIN_WIDTH);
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

  // The chat whose name is being typed: a new one's, as soon as it is made.
  const [namingId, setNamingId] = useState<string | null>(null);
  const onNamed = useCallback(
    (typed: boolean) => {
      setNamingId(null);
      if (typed) toNoteBox();
    },
    [toNoteBox],
  );

  const { chats, opened, error, ...edit } = useNotesChats({
    project,
    visible,
    onCreated: (chat) => {
      pickChat(chat.id);
      setNamingId(chat.id);
    },
    onDeleted: (id) => {
      if (activeChatID === id) pickChat(null);
    },
  });
  const [activeChatID, pickChat] = useActiveChat(project, chats);
  const loaded = useNoteMessages(project, activeChatID, visible);
  const { query, messages } = loaded;
  const groups = useMemo(() => buildDayGroups(messages), [messages]);
  const draftChats = useDraftChats(project);
  const search = useNotesSearch({ project, visible, focused, rootRef, onLeave: toNoteBox });
  const { reset: leaveSearch } = search;
  const { listRef, onScroll, highlightID, jumpTo, pinToEnd } = useNotesScroll({
    project,
    visible,
    chatID: activeChatID,
    notes: loaded,
    searching: search.on,
    onJump: useCallback(
      (chatID: string) => {
        leaveSearch();
        pickChat(chatID);
      },
      [leaveSearch, pickChat],
    ),
  });
  const openInItsProject = (hit: notes.OtherHit) => {
    noteTargets.set(hit.project, hit);
    useAppStore.getState().openProjectDetailView(hit.project, "notes");
  };

  useEffect(() => {
    if (visible) toNoteBox();
  }, [visible, toNoteBox]);

  useEffect(() => {
    if (visible && opened) void loadNoteDrafts(project);
  }, [visible, opened, project]);

  // The chat is the one on screen as the files are picked, not once they are read.
  const addFiles = async (chatID: string, files: FileList | File[]) =>
    addNoteDraftFiles(project, chatID, await readFiles(files));

  useEffect(() => {
    if (!visible) return;
    return registerFileDropHandler("notes", (x, y, paths) => {
      if (!pointInBox(rootRef.current, x, y)) return false;
      // No chat selected → nothing to attach to. Consume the drop so it
      // doesn't cascade to another handler with the wrong target.
      if (!activeChatID) return true;
      void readPaths(paths).then((files) => addNoteDraftFiles(project, activeChatID, files));
      return true;
    });
  }, [visible, project, activeChatID]);

  const sendNote = useSendNote(project, pinToEnd);

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!activeChatID) return;
    const files = Array.from(e.clipboardData?.items ?? []).flatMap((item) =>
      item.kind === "file" ? (item.getAsFile() ?? []) : [],
    );
    if (files.length > 0) {
      e.preventDefault();
      void addFiles(activeChatID, files);
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (activeChatID && e.dataTransfer?.files?.length) void addFiles(activeChatID, e.dataTransfer.files);
  };

  const isEmpty = !query.isPending && activeChatID !== null && messages.length === 0;
  // With no explicit pref, default to collapsed when there's nothing to
  // navigate to (fewer than 2 chats).
  const listShown = !narrow && chats.length > 0 && !(sidebarPref ?? chats.length < 2);
  const chatProps = {
    chats,
    activeId: activeChatID,
    drafts: draftChats,
    namingId,
    onNaming: setNamingId,
    onNamed,
    onSelect: pickChat,
    onCreate: edit.create,
    onRename: edit.rename,
    onPin: edit.pin,
    onDelete: edit.remove,
  };

  return (
    <div
      ref={rootRef}
      data-notes-page
      className="flex min-h-0 flex-1 flex-col bg-[var(--bg-primary)]"
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDrop={handleDrop}
    >
      <div className={`${SUBPAGE_COLUMN} flex min-h-0 flex-1 gap-4`}>
        {listShown && (
          <ChatList
            {...chatProps}
            sharedWith={sharedWith}
            onSearch={search.show}
            onCollapse={() => setSidebarCollapsed(true)}
            canDelete={chats.length > 1}
          />
        )}

        <div className="relative flex min-w-0 flex-1 flex-col">
          {chats.length > 0 && !listShown && (
            <div className="flex shrink-0 items-center gap-2 pt-3">
              {sharedWith && <SharedNotesChip sharedWith={sharedWith} />}
              <span className="flex-1" />
              <button type="button" onClick={search.show} className={`${BTN_SECONDARY} flex items-center gap-1.5`}>
                <SearchIcon />
                Search
              </button>
              <NotesChatSwitcher {...chatProps} narrow={narrow} onShowList={() => setSidebarCollapsed(false)} />
            </div>
          )}
          {search.open && (
            <NotesSearchBar
              inputRef={search.inputRef}
              value={search.text}
              onChange={search.setText}
              onClose={search.close}
            />
          )}
          {search.on && <NotesSearchResults {...search.results} onPick={jumpTo} onPickOther={openInItsProject} />}
          <div
            ref={listRef}
            onScroll={onScroll}
            className={`-mx-3 flex min-h-0 flex-1 flex-col overflow-y-auto pb-3 pt-3 ${search.on ? "hidden" : ""}`}
          >
            {error != null ? (
              <NotesUnavailable error={error} />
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
                {shown &&
                  groups.map(({ key, label, items }) => (
                    <div key={key}>
                      <NotesDaySeparator label={label} />
                      <div className="flex flex-col gap-0.5">
                        {items.map((m) => (
                          <NoteRow
                            key={m.id}
                            message={m}
                            projectName={project}
                            tabProject={tabProject}
                            highlight={m.id === highlightID}
                            onSave={loaded.save}
                            onDelete={loaded.remove}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
          <div className="pb-5 pt-2">
            <NotesComposer
              projectName={project}
              chatID={activeChatID}
              textareaRef={textareaRef}
              fileInputRef={fileInputRef}
              onAddFiles={(files) => activeChatID && void addFiles(activeChatID, files)}
              onPaste={handlePaste}
              onSend={() => activeChatID && void sendNote(activeChatID)}
              placeholder={activeChatID ? "Write a note…" : "Pick a chat…"}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
