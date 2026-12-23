import { useCallback, useRef, useState } from "react";
import { GitDiff } from "../../bridge/commands";
import { loadFileChanges, type FileChanges } from "../commitParts";

interface ChangedFile {
  path: string;
  status: string;
}

/** The one file open in the commit window's list: its diff, and its separate
 *  changes when it can go in by parts. `onChanges` hears of each read. */
export function useExpandedDiff(
  projectPath: string,
  onChanges: (path: string, changes: FileChanges | null) => void,
) {
  const [path, setPath] = useState<string | null>(null);
  const [diff, setDiff] = useState("");
  const [loading, setLoading] = useState(false);
  const [changes, setChanges] = useState<FileChanges | null>(null);
  const run = useRef(0);
  const shown = useRef(path);
  shown.current = path;
  const heard = useRef(onChanges);
  heard.current = onChanges;

  const read = useCallback(
    async (file: ChangedFile) => {
      const id = ++run.current;
      const current = () => run.current === id;
      const parts = async () => {
        // Only a file changed in place has changes to pick from.
        if (file.status !== "modified") return null;
        return loadFileChanges(projectPath, file.path);
      };
      await Promise.all([
        GitDiff(projectPath, [file.path])
          .catch(() => "Failed to load diff")
          .then((text: string) => {
            if (!current()) return;
            setDiff(text);
            setLoading(false);
          }),
        parts().then(
          (next) => {
            if (!current()) return;
            setChanges(next);
            heard.current(file.path, next);
          },
          // An lpm too old to split a file: it goes in whole.
          () => {
            if (current()) setChanges(null);
          },
        ),
      ]);
    },
    [projectPath],
  );

  const close = useCallback(() => {
    run.current++;
    setPath(null);
    setChanges(null);
  }, []);

  const show = useCallback(
    (file: ChangedFile) => {
      setPath(file.path);
      setDiff("");
      setChanges(null);
      setLoading(true);
      void read(file);
    },
    [read],
  );

  /** Reads the open file again, or closes it when it's no longer changed. */
  const refresh = useCallback(
    (files: ChangedFile[]) => {
      if (shown.current === null) return;
      const file = files.find((f) => f.path === shown.current);
      if (file) void read(file);
      else close();
    },
    [read, close],
  );

  return { path, diff, loading, changes, show, close, refresh };
}
