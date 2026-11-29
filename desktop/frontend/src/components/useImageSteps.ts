import { useEffect, useMemo, useRef, useState } from "react";
import { ListDirEntries } from "../../bridge/commands";
import { isImagePath } from "../composerValue";
import { basename, dirname, joinPath } from "../path";
import { parentPath, sortEntries, type DirEntry } from "./files/treeModel";
import { forgetReadAhead, readAheadImage } from "./imagePreview";
import { useHostFile } from "./useHostFile";
import { viewerLocation } from "./useFileViewerFile";

export interface ImageSteps {
  // 1-based, as the header shows it.
  position: number;
  total: number;
  prev: string | null;
  next: string | null;
  go: (absPath: string) => void;
}

interface Listing {
  root: string;
  dir: string;
  names: string[];
}

// The other images in the viewed image's folder, in the Files tab's order, and
// `go` to show one. The folder is listed again on every step, so images
// written since join the set.
export function useImageSteps(
  absPath: string,
  projectRoot: string,
  onHost: boolean,
  go: ((absPath: string) => void) | undefined,
  active: boolean,
): ImageSteps | null {
  const { root, rel } = useMemo(
    () => viewerLocation(absPath, projectRoot, onHost),
    [absPath, projectRoot, onHost],
  );
  const dir = parentPath(rel);
  // A host's file outside its project sits in no folder the project can list.
  const listable = active && !!go && isImagePath(absPath) && !rel.startsWith("/");
  const [listing, setListing] = useState<Listing | null>(null);

  useEffect(() => {
    if (!listable) return;
    let live = true;
    ListDirEntries(root, dir).then(
      (raw: unknown) => {
        if (!live) return;
        const entries = Array.isArray(raw) ? (raw as DirEntry[]) : [];
        const names = sortEntries(entries)
          .filter((e) => !e.isDir && isImagePath(e.name))
          .map((e) => e.name);
        setListing({ root, dir, names });
      },
      () => live && setListing({ root, dir, names: [] }),
    );
    return () => {
      live = false;
    };
  }, [listable, root, dir, absPath]);

  const steps = useMemo((): ImageSteps | null => {
    if (!go || !listable || !listing || listing.root !== root || listing.dir !== dir) return null;
    const { names } = listing;
    const at = names.indexOf(basename(absPath));
    if (at < 0 || names.length < 2) return null;
    const folder = dirname(absPath);
    const pathAt = (i: number) => (i >= 0 && i < names.length ? joinPath(folder, names[i]) : null);
    return { position: at + 1, total: names.length, prev: pathAt(at - 1), next: pathAt(at + 1), go };
  }, [go, listable, listing, root, dir, absPath]);

  useEffect(() => (active ? forgetReadAhead : undefined), [active]);

  const onSshHost = useHostFile(projectRoot, root, rel) !== null;
  const prev = steps?.prev ?? null;
  const next = steps?.next ?? null;
  const lastShown = useRef<string | null>(null);
  useEffect(() => {
    // The image just stepped away from was read a moment ago; only the way ahead is new.
    const from = lastShown.current;
    lastShown.current = absPath;
    for (const path of [next, prev]) {
      if (path && path !== from) {
        readAheadImage(path, onSshHost ? viewerLocation(path, projectRoot, onHost) : null);
      }
    }
  }, [absPath, prev, next, onSshHost, projectRoot, onHost]);

  return steps;
}
