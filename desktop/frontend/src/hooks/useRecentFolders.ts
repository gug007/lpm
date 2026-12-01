import { useEffect, useState } from "react";
import { RecentFolders } from "../../bridge/commands";
import { recentFolders, type RecentFolder } from "../recentFolders";

// Placeholder rows only for a read slower than this, so a quick one doesn't flash.
const SCANNING_AFTER_MS = 150;

export type RecentFoldersState =
  | { status: "waiting"; folders: [] }
  | { status: "scanning"; folders: [] }
  | { status: "ready"; folders: RecentFolder[] };

export function useRecentFolders(): RecentFoldersState {
  const [folders, setFolders] = useState<RecentFolder[] | null>(null);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => live && setSlow(true), SCANNING_AFTER_MS);
    RecentFolders()
      .then(
        (list) => live && setFolders(recentFolders(list)),
        () => live && setFolders([]),
      )
      .finally(() => clearTimeout(timer));
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);

  if (folders) return { status: "ready", folders };
  return { status: slow ? "scanning" : "waiting", folders: [] };
}
