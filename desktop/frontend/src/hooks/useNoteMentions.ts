import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NotesMentions } from "../../bridge/commands";
import { useDeletedNoteIds } from "../components/notes/noteDeletes";
import { mentionGroup, type MentionItem } from "../mentions";
import { namesKind } from "../mentionSearch";
import { noteMentionItem, notesWith, type MentionNote } from "../noteMentions";

const LATEST = 20;
// Shorter than this is in nearly every note.
const MIN_SEARCH = 2;

const NONE: MentionNote[] = [];

/** The project's notes for the "@" menu: the newest behind one row, and those
 *  with the words typed. Read at an "@", not as the prompt takes focus, as
 *  opening notes can ask for the Keychain. None when they can't be opened. */
export function useNoteMentions(projectName: string, active: boolean) {
  const deleted = useDeletedNoteIds(projectName);
  const [latest, setLatest] = useState(NONE);
  const [found, setFound] = useState(NONE);
  const live = useRef("");
  const reading = useRef(false);
  const next = useRef<string | null>(null);

  useEffect(() => {
    live.current = active ? projectName : "";
    setLatest(NONE);
    setFound(NONE);
    return () => {
      live.current = "";
    };
  }, [projectName, active]);

  // One read at a time, and after it the one for what was typed meanwhile.
  const readFor = useCallback(
    async (frag: string) => {
      const query = frag.trim();
      if (!active || (query && query.length < MIN_SEARCH)) return;
      next.current = query;
      if (reading.current) return;
      reading.current = true;
      while (next.current !== null) {
        const asked: string = next.current;
        next.current = null;
        const notes = await NotesMentions(projectName, asked, LATEST).catch(() => NONE);
        if (live.current !== projectName) break;
        (asked ? setFound : setLatest)((prev) => (sameNotes(prev, notes) ? prev : notes));
      }
      next.current = null;
      reading.current = false;
    },
    [active, projectName],
  );

  const group = useMemo(() => {
    const items = latest.filter((note) => !deleted.has(note.id)).map(noteMentionItem);
    return mentionGroup("note", "Notes", latest.length < LATEST ? "note" : "latest note", items);
  }, [latest, deleted]);

  const find = useCallback(
    (frag: string): MentionItem[] =>
      frag.trim().length < MIN_SEARCH
        ? []
        : withAll(notesWith(frag, [...found, ...latest], deleted).map(noteMentionItem), namesKind(frag, "note") ? group?.children : undefined),
    [found, latest, deleted, group],
  );

  return { group, find, readFor };
}

const withAll = (found: MentionItem[], all: MentionItem[] = []) => [
  ...found,
  ...all.filter((it) => !found.some((one) => one.insert === it.insert)),
];

function sameNotes(a: MentionNote[], b: MentionNote[]): boolean {
  return a.length === b.length && a.every((note, i) => note.id === b[i].id && note.text === b[i].text);
}
