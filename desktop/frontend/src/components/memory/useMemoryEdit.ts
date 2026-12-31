import { useEffect, useState } from "react";
import { WriteMemorySession } from "../../../bridge/commands";
import { lastSaverOf } from "../../memoryStage";
import { toast } from "../../notifications/toast";
import { hasConflictMarks, mergeTexts } from "../../textMerge";
import type { MemorySession } from "../../types";

export interface MemoryEdit {
  draft: string;
  // What the file read when editing started, or when it was last caught up with.
  baseline: string;
  // The file as an agent saved it since, with text here that isn't in it.
  theirs: string | null;
  // Whether the text marks lines both changed, so there is still a side to pick.
  marked: boolean;
}

/** The open session's editor. Agents write the same file, so a save only goes
 *  through while the file still reads as it did; when it doesn't, the text
 *  stays until one of the two ways out is picked. */
export function useMemoryEdit(projectName: string, session: MemorySession | undefined, refresh: () => Promise<void>) {
  const [edit, setEdit] = useState<{ name: string; draft: string; baseline: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const open = edit && session?.name === edit.name ? edit : null;
  const now = session?.content;
  const untouched = !!open && open.draft === open.baseline;
  const settled = !!open && now !== undefined && now !== open.baseline && (untouched || now === open.draft);

  useEffect(() => {
    if (settled && now !== undefined) setEdit((e) => e && { ...e, draft: now, baseline: now });
  }, [settled, now]);

  const theirs = open && now !== undefined && now !== open.baseline && !settled ? now : null;

  const write = async (content: string, baseline: string) => {
    if (!open) return;
    setSaving(true);
    try {
      await WriteMemorySession(projectName, open.name, content, baseline);
      setEdit(null);
      await refresh();
    } catch (err) {
      if (String(err).includes("modified")) await refresh();
      else toast.error(`Couldn't save memory: ${String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return {
    edit: open && { draft: open.draft, baseline: open.baseline, theirs, marked: hasConflictMarks(open.draft) },
    saving,
    start: (s: MemorySession) => setEdit({ name: s.name, draft: s.content, baseline: s.content }),
    stop: () => setEdit(null),
    change: (draft: string) => setEdit((e) => e && { ...e, draft }),
    save: () => (open ? write(open.draft, open.baseline) : Promise.resolve()),
    addMine: async () => {
      if (!open || theirs === null) return;
      const merged = mergeTexts(open.baseline, open.draft, theirs, { mine: "You", theirs: lastSaverOf(theirs) });
      if (merged.marked) setEdit({ ...open, draft: merged.text, baseline: theirs });
      else await write(merged.text, theirs);
    },
  };
}
