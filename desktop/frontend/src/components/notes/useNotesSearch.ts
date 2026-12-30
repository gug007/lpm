import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useQuery } from "@tanstack/react-query";
import { NotesSearch, NotesSearchOthers } from "../../../bridge/commands";
import type { notes } from "../../../bridge/models";
import { useDebounced } from "../../hooks/useDebounced";
import { useKeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { inTextScope } from "../../shortcutScope";
import { blockingDialogOpen } from "../ui/blockingDialog";
import { useDeletedNoteIds } from "./noteDeletes";
import { buildHighlighter } from "./notesHighlight";
import { othersKey, searchKey } from "./notesQueries";

const LIMIT = 50;

interface NotesSearchOptions {
  project: string;
  visible: boolean;
  // Whether the page has the keyboard, so ⌘F is its own.
  focused: boolean;
  rootRef: RefObject<HTMLElement | null>;
  // Where the cursor goes once the search closes.
  onLeave: () => void;
}

/** The page's search: its field, and what it finds here and in other projects. */
export function useNotesSearch({ project, visible, focused, rootRef, onLeave }: NotesSearchOptions) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const query = useDebounced(text, 180).trim();
  // Compile once per token set: otherwise highlightTokens would build a fresh
  // regex per hit on every render of the results list.
  const highlighter = useMemo(() => buildHighlighter(query ? query.split(/\s+/) : []), [query]);
  // The results take the list's place only once there is something to look for.
  const on = open && text.trim().length > 0;

  const show = useCallback(() => {
    setOpen(true);
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  const reset = useCallback(() => {
    setOpen(false);
    setText("");
  }, []);
  const close = () => {
    reset();
    onLeave();
  };

  // ⌘F searches the notes, from the note box too, not the terminal under them.
  useKeyboardShortcut(
    { key: "f", meta: true, cmdOnly: true, shift: false, preventDefault: false },
    (event) => {
      if (blockingDialogOpen()) return;
      const inside = event.target instanceof Node && rootRef.current?.contains(event.target);
      if (!inside && inTextScope(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      show();
    },
    focused,
    true,
  );

  const deleted = useDeletedNoteIds(project);
  // Gated on the debounced value so a mid-typing render doesn't fire an
  // empty-query request before the user has settled.
  const enabled = visible && query.length > 0;
  const here = useQuery({
    queryKey: searchKey(project, query),
    queryFn: async () => (await NotesSearch(project, query, LIMIT)) ?? [],
    enabled,
    // Notes change between two searches for the same words, here or on a phone.
    staleTime: 0,
  });
  // On its own, so this project's results never wait for the others'. A paired
  // computer on an older lpm can't answer, and then there are none.
  const others = useQuery({
    queryKey: othersKey(project, query),
    queryFn: async () => (await NotesSearchOthers(project, query, LIMIT)) ?? [],
    enabled,
    staleTime: 0,
    retry: false,
  });
  const hits = useMemo<notes.SearchHit[]>(
    () => here.data?.filter((hit: notes.SearchHit) => !deleted.has(hit.id)) ?? [],
    [here.data, deleted],
  );

  return {
    open,
    on,
    text,
    setText,
    inputRef,
    show,
    close,
    reset,
    results: {
      query,
      hits,
      others: (others.data ?? []) as notes.OtherHit[],
      pending: here.isPending,
      othersPending: others.isPending,
      error: here.isError ? here.error : null,
      highlighter,
    },
  };
}
