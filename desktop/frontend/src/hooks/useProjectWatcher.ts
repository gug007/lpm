import { useEffect } from "react";
import {
  StartWatchingProject,
  StopWatchingProject,
} from "../../bridge/commands";
import { REALM } from "../mirror";
import { parsePeerMarker } from "../peer/markers";
import { watchConnectedPeers } from "../peer/route";
import { noteWatchStarted, noteWatchStopped } from "../watchGaps";

// Drives the file watch this window keeps on the given root. Each window has
// its own, on the machine the project lives on; naming the root on stop routes
// it there and keeps a late stop from ending the watch that replaced it.
export function useProjectWatcher(root: string | null | undefined): void {
  useEffect(() => {
    if (!root) return;
    let left = false;
    const start = () => {
      StartWatchingProject(root, REALM.id)
        .then(() => {
          if (!left) noteWatchStarted(root);
        })
        .catch(() => {});
    };
    start();

    // A paired computer's watch ends with its connection: ask again once back.
    const slug = parsePeerMarker(root)?.slug;
    let connected: boolean | null = null;
    const offPeers = slug
      ? watchConnectedPeers((peers) => {
          const now = peers.some((p) => p.slug === slug);
          const back = now && connected === false;
          connected = now;
          if (!back) return;
          noteWatchStopped(root);
          start();
        })
      : () => {};

    return () => {
      left = true;
      offPeers();
      noteWatchStopped(root);
      StopWatchingProject(root, REALM.id).catch(() => {});
    };
  }, [root]);
}
