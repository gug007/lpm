import { useCallback, useState } from "react";
import { toast } from "../../notifications/toast";
import { GitDiscardFiles } from "../../../bridge/commands";
import { announceDiscard } from "../../gitDiscardUndo";
import { discardTarget, discardedText, type DiscardTarget } from "./discardTarget";
import type { Item } from "./treeModel";
import type { Changes } from "./useChangedFiles";

export function targetOf(item: Item, changes: Changes): DiscardTarget | null {
  if (changes.status !== "ready") return null;
  const files = changes.files.filter(({ path }) =>
    item.isDir ? path.startsWith(`${item.path}/`) : path === item.path,
  );
  if (files.length === 0) return null;
  return discardTarget(item.path, item.isDir, files);
}

// Restoring a changed row to HEAD, confirmed first: the tree asks, the dialog
// confirms, and the watcher refreshes the list and any open buffer.
export function useFileDiscard(root: string, changes: Changes) {
  const [target, setTarget] = useState<DiscardTarget | null>(null);
  const [busy, setBusy] = useState(false);

  const request = useCallback(
    (item: Item) => {
      const next = targetOf(item, changes);
      if (next) setTarget(next);
    },
    [changes],
  );

  const cancel = useCallback(() => setTarget(null), []);

  const confirm = useCallback(async () => {
    if (!target) return;
    setBusy(true);
    try {
      const kept = await GitDiscardFiles(root, target.paths);
      announceDiscard(root, kept, discardedText(target));
      setTarget(null);
    } catch (err: unknown) {
      toast.error(`Discard failed: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }, [root, target]);

  return { target, busy, request, cancel, confirm };
}
