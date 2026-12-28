import { useEffect, useState } from "react";
import { CopyMergePreview } from "../../bridge/commands";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import type { CopyMerge } from "../copyMerge";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";

export interface CopyMergeTarget {
  copy: ProjectInfo;
  original: ProjectInfo;
  // The original's name as the sidebar shows it.
  label: string;
  // Null until Git has counted, and when it can't.
  look: CopyMerge | null;
  error: string | null;
}

/** The project `name` was copied from, and what merging into it would bring, looked
 *  up again each time `asked` turns on. Null for what isn't a copy. */
export function useCopyMerge(name: string, asked: boolean): CopyMergeTarget | null {
  const copy = useAppStore((s) => s.projects.find((p) => p.name === name));
  const original = useAppStore((s) => (copy?.parentName ? s.projects.find((p) => p.name === copy.parentName) : undefined));
  const label = useAppStore((s) => (original ? displayNameForProjectName(original.name, s.projects) : ""));
  const [found, setFound] = useState<{ look: CopyMerge | null; error: string | null }>({ look: null, error: null });
  const isCopy = !!original;

  useEffect(() => {
    if (!asked || !isCopy) return;
    let current = true;
    setFound({ look: null, error: null });
    CopyMergePreview(name).then(
      (look) => current && setFound({ look, error: null }),
      (err: unknown) => current && setFound({ look: null, error: String(err) }),
    );
    return () => {
      current = false;
    };
  }, [name, asked, isCopy]);

  return copy && original ? { copy, original, label, ...found } : null;
}
