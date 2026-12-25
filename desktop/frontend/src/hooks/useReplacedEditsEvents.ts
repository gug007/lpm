import { useEffect, useRef } from "react";
import { EventsOn } from "../../bridge/runtime";
import type { FollowReplaced } from "../followApi";
import { peerAlias, type PeerClient } from "../peer/usePeerState";
import { announceReplaced, noteEditsBack } from "../replacedEditsToast";

// Every window says it, and the message goes from all of them once the edits are
// back.
export function useReplacedEditsEvents(peers: PeerClient[]): void {
  const latest = useRef(peers);
  latest.current = peers;
  useEffect(() => {
    const offReplaced = EventsOn("follow-replaced", (payload: FollowReplaced) => {
      if (payload?.project && payload.replaced) announceReplaced(payload, peerAlias(latest.current, payload.slug));
    });
    const offBack = EventsOn("follow-put-back", (payload: { project: string; id: string }) => {
      if (payload?.project) noteEditsBack(payload.project, payload.id);
    });
    return () => {
      offReplaced();
      offBack();
    };
  }, []);
}
