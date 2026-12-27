import { useMemo, useState } from "react";
import { sharedSetup, type LeftOut } from "../sharedSetup";

interface SharedFile {
  content: string;
  original: string;
  loaded: boolean;
  dirty: boolean;
  error: string | null;
  setContent: (yaml: string) => void;
}

/** How a project without a shared file gets one: from the person's own config,
 *  or from nothing. */
export function useSharedStart(file: SharedFile, own: string) {
  const [opened, setOpened] = useState(false);
  const [leftOut, setLeftOut] = useState<LeftOut[]>([]);
  const asking = file.loaded && !file.error && !opened && file.original.trim() === "" && file.content.trim() === "";
  const setup = useMemo(() => (asking ? sharedSetup(own) : null), [asking, own]);
  return {
    asking,
    copyOwn: setup
      ? () => {
          file.setContent(setup.yaml);
          setLeftOut(setup.leftOut);
          setOpened(true);
        }
      : null,
    startEmpty: () => setOpened(true),
    // What the copy in the editor doesn't have, until it's saved.
    leftOut: file.dirty ? leftOut : [],
    dismissLeftOut: () => setLeftOut([]),
    reset: () => {
      setOpened(false);
      setLeftOut([]);
    },
  };
}
