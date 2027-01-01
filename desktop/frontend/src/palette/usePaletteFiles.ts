import { useEffect, useRef, useState } from "react";
import type { FilePlace } from "../components/files/filePlace";
import type { IndexEntry, RankedFiles } from "../components/files/filesFilter";
import { readFileIndex } from "../components/files/useFileIndex";
import { useRankedFiles } from "../components/files/useRankedFiles";

export const FILES_MIN = 2;

export interface PaletteFiles {
  ranked: RankedFiles | null;
  /** Where in the file to open it, when the words end in a line. */
  place: FilePlace | null;
}

/** The files of the project at `root` that `query` finds, ranked as the Files
 *  filter ranks them. They are read once, when it first has enough letters. */
export function usePaletteFiles(root: string, query: string, on: boolean): PaletteFiles {
  const wanted = on && root !== "" && query.trim().length >= FILES_MIN;
  const [list, setList] = useState<{ root: string; files: IndexEntry[] } | null>(null);
  const asked = useRef("");
  useEffect(() => {
    if (!wanted || asked.current === root) return;
    asked.current = root;
    void readFileIndex(root).then(
      (entries) => setList({ root, files: entries.filter((entry) => !entry.isDir) }),
      () => {},
    );
  }, [root, wanted]);
  return useRankedFiles(wanted && list?.root === root ? list.files : null, query);
}
