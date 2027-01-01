import { useMemo, useState } from "react";
import { toast } from "../notifications/toast";
import { basename, joinAbs } from "../path";
import { useUnsavedEdits, type TabEdits } from "../store/unsavedEdits";

const NO_TABS: ReadonlyMap<string, TabEdits> = new Map();

/** The commit window's files with edits an open tab hasn't saved: `unsaved` is
 *  all of them, `paths` the ones going in. */
export function useUnsavedInCommit(
  open: boolean,
  projectPath: string,
  files: readonly { path: string }[],
  selected: ReadonlySet<string>,
  onSaved: () => void,
) {
  const tabs = useUnsavedEdits((s) => (open ? s.tabs : NO_TABS));
  const [saving, setSaving] = useState(false);

  const unsaved = useMemo(() => {
    const edited = new Set<string>();
    for (const { root, dirty } of tabs.values()) for (const path of dirty) edited.add(joinAbs(root, path));
    return new Set(edited.size ? files.map((f) => f.path).filter((p) => edited.has(joinAbs(projectPath, p))) : []);
  }, [tabs, projectPath, files]);
  const paths = useMemo(() => [...unsaved].filter((p) => selected.has(p)), [unsaved, selected]);

  // A file that changed on disk as well is settled in its tab, so `leave` lets it be seen.
  const save = async (leave: () => void) => {
    setSaving(true);
    const moved: { path: string; show: () => void }[] = [];
    let saved = 0;
    for (const file of paths) {
      const abs = joinAbs(projectPath, file);
      let landed = true;
      for (const tab of tabs.values()) {
        const path = [...tab.dirty].find((p) => joinAbs(tab.root, p) === abs);
        if (path === undefined) continue;
        const result = await tab.save(path);
        if (result !== "saved") landed = false;
        if (result === "conflict") moved.push({ path, show: () => tab.show(path) });
      }
      if (landed) saved++;
    }
    setSaving(false);
    if (saved > 0) toast.success(saved === 1 ? "Saved" : `Saved ${saved} files`);
    onSaved();
    if (moved.length === 0) return;
    leave();
    moved[0].show();
    toast.error(
      `${basename(moved[0].path)} also changed on disk, so it wasn't saved. Pick which version to keep in its tab.`,
    );
  };

  return { unsaved, paths, saving, save };
}
