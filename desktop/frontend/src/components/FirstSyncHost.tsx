import { useEffect, useRef } from "react";
import { EventsOn } from "../../bridge/runtime";
import { tellFirstSyncEnd } from "../firstSyncNews";
import { toast } from "../notifications/toast";
import { peerAlias, type PeerClient } from "../peer/usePeerState";
import {
  cancelFirstSync,
  hideFirstSync,
  noteFirstSyncDone,
  noteFirstSyncProgress,
  onFirstSyncEnd,
  useFirstSyncs,
} from "../store/firstSyncs";
import type { SyncDone, SyncProgress } from "../syncApi";
import { SyncSetupModal } from "./SyncSetupModal";

/** The dialog on a first sync, and an ear for the ones whose dialog is closed.
 *  `speaks` in one window only, or each would say how they ended. */
export function FirstSyncHost({ peers, speaks }: { peers: PeerClient[]; speaks: boolean }) {
  const sync = useFirstSyncs((s) => (s.shown ? s.syncs[s.shown] : undefined));
  const latest = useRef({ peers, speaks });
  latest.current = { peers, speaks };

  useEffect(() => {
    const offEnd = onFirstSyncEnd((end) => {
      // One this window couldn't even start is known to no other.
      if (latest.current.speaks || !end.done.id) {
        tellFirstSyncEnd(end, (slug) => peerAlias(latest.current.peers, slug));
      }
    });
    const offProgress = EventsOn("sync-progress", (p: SyncProgress) => {
      if (p?.id) noteFirstSyncProgress(p);
    });
    const offDone = EventsOn("sync-done", (done: SyncDone) => {
      if (done?.id) noteFirstSyncDone(done);
    });
    return () => {
      offEnd();
      offProgress();
      offDone();
    };
  }, []);

  if (!sync) return null;
  return (
    <SyncSetupModal
      sync={sync}
      macName={peerAlias(peers, sync.slug)}
      onClose={hideFirstSync}
      onCancel={() => void cancelFirstSync().catch((err) => toast.error(String(err)))}
    />
  );
}
