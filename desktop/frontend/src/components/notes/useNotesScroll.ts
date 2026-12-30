import { useCallback, useEffect, useRef, useState, type UIEvent } from "react";
import type { notes } from "../../../bridge/models";
import { noteTargets, type NoteTarget } from "../../store/noteTarget";
import type { useNoteMessages } from "./useNoteMessages";

const HIGHLIGHT_MS = 1800;

interface NotesScrollOptions {
  project: string;
  visible: boolean;
  chatID: string | null;
  notes: Pick<ReturnType<typeof useNoteMessages>, "query" | "messages">;
  // The results stand in for the list, which has to be back to scroll to a note.
  searching: boolean;
  // A note asked for: its chat is to be the one on screen.
  onJump: (chatID: string) => void;
}

/** Where the list of notes is: at its end as they come in, or at one that was
 *  picked in a search, here or in another project. */
export function useNotesScroll({ project, visible, chatID, notes: loaded, searching, onJump }: NotesScrollOptions) {
  const { query, messages } = loaded;
  const listRef = useRef<HTMLDivElement | null>(null);
  // While true, any layout/resize of the list pins scroll to bottom: covers
  // async image decodes growing content after the initial scroll. Cleared
  // when the user scrolls away from the bottom.
  const pinToBottomRef = useRef(false);
  const [highlightID, setHighlightID] = useState<string | null>(null);
  const [jump, setJump] = useState<NoteTarget | null>(null);

  // Fresh landing on a chat should scroll to bottom regardless of whether
  // data is cached with 1 or N pages.
  useEffect(() => {
    pinToBottomRef.current = true;
  }, [chatID]);

  useEffect(() => {
    const el = listRef.current;
    if (el && pinToBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // Separately observe the current children so late image decodes (which
  // grow scrollHeight after layout) re-pin. Rebuilds only on chat switch:
  // new messages are handled by the effect above.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (pinToBottomRef.current) el.scrollTop = el.scrollHeight;
    });
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [chatID]);

  const { data, hasNextPage, isFetchingNextPage, fetchNextPage, isFetching } = query;
  const onScroll = useCallback(
    (e: UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 16;
      if (!nearBottom) pinToBottomRef.current = false;
      if (el.scrollTop < 80 && hasNextPage && !isFetchingNextPage) fetchNextPage();
    },
    [hasNextPage, isFetchingNextPage, fetchNextPage],
  );

  const jumpTo = useCallback(
    ({ id, chatId }: NoteTarget) => {
      setJump({ id, chatId });
      setHighlightID(id);
      onJump(chatId);
    },
    [onJump],
  );

  useEffect(() => {
    if (!visible) return;
    const take = () => {
      const target = noteTargets.take(project);
      if (target) jumpTo(target);
    };
    take();
    return noteTargets.on(take);
  }, [visible, project, jumpTo]);

  useEffect(() => {
    if (!jump || searching || chatID !== jump.chatId || !data || isFetching) return;
    if (messages.some((m: notes.Message) => m.id === jump.id)) {
      setJump(null);
      pinToBottomRef.current = false;
      requestAnimationFrame(() => {
        listRef.current
          ?.querySelector<HTMLElement>(`[data-msg-id="${jump.id}"]`)
          ?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      window.setTimeout(() => setHighlightID((id) => (id === jump.id ? null : id)), HIGHLIGHT_MS);
      return;
    }
    if (hasNextPage) {
      fetchNextPage();
      return;
    }
    setJump(null);
    setHighlightID(null);
  }, [jump, searching, chatID, data, messages, isFetching, hasNextPage, fetchNextPage]);

  const pinToEnd = useCallback(() => {
    pinToBottomRef.current = true;
  }, []);
  return { listRef, onScroll, highlightID, jumpTo, pinToEnd };
}
