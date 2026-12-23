import { useEffect, useState } from "react";
import { RecentFolders } from "../../bridge/commands";
import { lastAgent, recentFolders, type SuggestedFolder } from "../recentFolders";
import { aiAvailability, checkAICLIs } from "./useAIPicker";

// Placeholder rows only for a read slower than this, so a quick one doesn't flash.
const SCANNING_AFTER_MS = 150;

export type RecentFoldersState =
  | { status: "waiting"; folders: [] }
  | { status: "scanning"; folders: [] }
  | { status: "ready"; folders: SuggestedFolder[] };

// The agent CLIs come with the folders, so the start button is there from the
// first frame and never slides in under the pointer.
async function read(): Promise<SuggestedFolder[]> {
  const [folders, installed] = await Promise.all([
    RecentFolders().then(recentFolders, () => []),
    checkAICLIs().then(aiAvailability).catch(() => ({})),
  ]);
  return folders.map((folder) => ({ ...folder, agent: lastAgent(folder, installed) }));
}

export function useRecentFolders(): RecentFoldersState {
  const [folders, setFolders] = useState<SuggestedFolder[] | null>(null);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => live && setSlow(true), SCANNING_AFTER_MS);
    void read().then((list) => {
      clearTimeout(timer);
      if (live) setFolders(list);
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);

  if (folders) return { status: "ready", folders };
  return { status: slow ? "scanning" : "waiting", folders: [] };
}
