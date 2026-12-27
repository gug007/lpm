import { PeerState } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { MACHINE } from "../machineWords";

// A wait on work a paired computer is doing ends with this when the connection
// drops, so it can be told from the work itself failing.
export class LostPeerError extends Error {
  constructor() {
    super(`Lost connection to the remote ${MACHINE.noun}.`);
    this.name = "LostPeerError";
  }
}

// Invoke `onLost` when the given peer is no longer connected. Returns an
// unsubscribe for the underlying peer-state-changed listener.
export function watchPeerLoss(slug: string, onLost: () => void): () => void {
  return EventsOn("peer-state-changed", () => {
    void PeerState()
      .then((s) => {
        const peers =
          (s as { peers?: { slug: string; connected: boolean }[] } | null)?.peers ?? [];
        if (!peers.some((pe) => pe.slug === slug && pe.connected)) onLost();
      })
      .catch(() => {});
  });
}
