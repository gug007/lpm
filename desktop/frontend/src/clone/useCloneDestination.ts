import { useCallback, useEffect, useState } from "react";
import { ListDirs } from "../../bridge/commands";
import { joinPath } from "../path";
import { prefixRoot } from "../peer/markers";

const SETTLE_MS = 250;

// Listing a folder fails when it isn't there.
async function folderExists(path: string): Promise<boolean> {
  try {
    const listing = (await ListDirs(path)) as { path?: unknown } | null;
    return typeof listing?.path === "string";
  } catch {
    return false;
  }
}

export interface CloneDestination {
  // Where the clone lands, marked with its machine; "" until both parts are known.
  path: string;
  // A folder is there already.
  taken: boolean;
  // Looks again now, for a folder made or removed since.
  recheck: () => Promise<boolean>;
}

// The folder a clone would make: the project name inside the picked one, on the
// paired computer `slug` names or on this one.
export function useCloneDestination(destParent: string, name: string, slug: string | null): CloneDestination {
  const parent = destParent.trim();
  const path = parent && name ? joinPath(slug ? prefixRoot(slug, parent) : parent, name) : "";
  const [takenPath, setTakenPath] = useState("");

  useEffect(() => {
    if (!path) return;
    let live = true;
    const timer = setTimeout(() => {
      void folderExists(path).then((exists) => live && setTakenPath(exists ? path : ""));
    }, SETTLE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [path]);

  const recheck = useCallback(async () => {
    const exists = path !== "" && (await folderExists(path));
    setTakenPath(exists ? path : "");
    return exists;
  }, [path]);

  return { path, taken: path !== "" && takenPath === path, recheck };
}
