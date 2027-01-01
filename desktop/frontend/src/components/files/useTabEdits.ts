import { useEffect, useRef, useState, type RefObject } from "react";
import { useAppStore } from "../../store/app";
import { useUnsavedEdits } from "../../store/unsavedEdits";
import type { MonacoDiffPoolHandle } from "../review/MonacoDiffPoolImpl";
import type { useChangesView } from "./useChangesView";
import type { useFileBuffer } from "./useFileBuffer";

interface TabEditsOptions {
  /** Undefined for a pane that isn't a tab. */
  tabId: string | undefined;
  root: string;
  projectName: string;
  active: boolean;
  buffer: ReturnType<typeof useFileBuffer>;
  git: ReturnType<typeof useChangesView>;
  stackDirty: ReadonlySet<string>;
  stackRef: RefObject<MonacoDiffPoolHandle | null>;
  openFile: (path: string) => void;
}

/** Lets the Commit window know of a tab's unsaved edits, those of its editor and
 *  of its stack of diffs, and save them or bring them forward. */
export function useTabEdits(options: TabEditsOptions): void {
  const { tabId, root, active, buffer, git, stackDirty, stackRef } = options;
  const bufferDirty = buffer.dirtyPaths;
  const latest = useRef(options);
  latest.current = options;
  const [wanted, setWanted] = useState<string | null>(null);

  useEffect(() => {
    if (!tabId) return;
    const dirty = new Set([...bufferDirty, ...stackDirty]);
    const edits = {
      root,
      dirty,
      save: async (path: string) => {
        const { buffer, stackDirty, stackRef } = latest.current;
        const inEditor = buffer.dirtyPaths.has(path) ? await buffer.saveDraft(path) : "saved";
        if (inEditor !== "saved" || !stackDirty.has(path)) return inEditor;
        return (await stackRef.current?.saveFile(path)) ?? "failed";
      },
      show: (path: string) => {
        const { projectName, buffer, git, openFile } = latest.current;
        useAppStore.getState().focusProjectTerminal(projectName, tabId);
        if (buffer.dirtyPaths.has(path)) return openFile(path);
        git.showScope("uncommitted");
        git.showChangesOnly(true);
        git.showAllChanges(true);
        setWanted(path);
      },
    };
    useUnsavedEdits.getState().put(tabId, dirty.size > 0 ? edits : null);
  }, [tabId, root, bufferDirty, stackDirty]);

  useEffect(() => {
    if (tabId) return () => useUnsavedEdits.getState().put(tabId, null);
  }, [tabId]);

  // A stack out of sight can't scroll.
  const stackShown = active && git.allChanges && !git.readOnlyScope;
  useEffect(() => {
    if (!wanted || !stackShown) return;
    stackRef.current?.scrollToFile(wanted);
    setWanted(null);
  }, [wanted, stackShown, stackRef]);
}
