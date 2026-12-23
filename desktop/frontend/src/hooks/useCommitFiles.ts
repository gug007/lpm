import { useState } from "react";
import { GitChangedFiles } from "../../bridge/commands";
import { main } from "../../bridge/models";
import { lostTicksText, type CarryBy } from "../commitParts";
import { toast } from "../notifications/toast";
import { useCommitSelection } from "./useCommitSelection";
import { useExpandedDiff } from "./useExpandedDiff";

type ChangedFile = main.ChangedFile;

/** The commit window's changed files: which go in, whole or in part, and the
 *  one open to its diff. */
export function useCommitFiles(projectPath: string) {
  const [files, setFiles] = useState<ChangedFile[]>([]);
  const selection = useCommitSelection(projectPath);
  const expanded = useExpandedDiff(projectPath, (path, changes) => {
    if (selection.carry(path, changes)) toast(lostTicksText([path]));
  });
  const { picks } = selection;

  const clear = () => {
    setFiles([]);
    selection.clear();
    expanded.close();
  };

  /** The list as the window opens, all of it ticked. */
  const fill = (list: ChangedFile[]) => {
    setFiles(list);
    selection.selectFiles(list.map((f) => f.path), true);
  };

  const toggleDiff = (path: string) => {
    const file = files.find((f) => f.path === path);
    if (expanded.path === path || !file) expanded.close();
    else expanded.show(file);
  };

  const toggleChange = (index: number) => {
    if (expanded.path && expanded.changes) selection.toggleChange(expanded.path, expanded.changes, index);
  };

  const reload = async (by: CarryBy = "text") => {
    const list: ChangedFile[] = (await GitChangedFiles(projectPath)) || [];
    setFiles(list);
    const reread = await selection.refresh(list.map((f) => f.path), by);
    expanded.refresh(list);
    return { list, ...reread };
  };

  const refresh = () => {
    reload()
      .then(({ lost }) => {
        if (lost.length > 0) toast(lostTicksText(lost));
      })
      .catch((err) => toast.error(`Couldn't reload the changes: ${err}`));
  };

  /** A pick is of the file as it was read, so one that changed since stops what
   *  was asked for: opens the file as it is now. */
  const openMoved = async () => {
    if (selection.contents().picks.length === 0) return;
    const { list, moved } = await reload().catch(() => ({ list: [], moved: [] as string[] }));
    const file = list.find((f) => f.path === moved[0]);
    if (file && file.path !== expanded.path) expanded.show(file);
  };

  /** A formatter hook rewrote `changed`: the ticks move to the same places, for
   *  Try again. Answers with the files where one couldn't. */
  const followHook = async (changed: string[]): Promise<string[]> => {
    if (!changed.some((path) => picks.has(path))) return [];
    const { lost } = await reload("place").catch(() => ({ lost: [] as string[] }));
    if (lost.length > 0) toast.error(lostTicksText(lost));
    return lost;
  };

  return {
    files,
    ...selection,
    expanded,
    ticked: (expanded.path && picks.get(expanded.path)?.ticked) || null,
    clear,
    fill,
    toggleDiff,
    toggleChange,
    reload,
    refresh,
    openMoved,
    followHook,
  };
}
