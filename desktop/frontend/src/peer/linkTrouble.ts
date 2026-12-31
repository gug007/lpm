import { peerStatus, rttText, type PeerStatus } from "./peerStatus";
import type { PeerClient } from "./usePeerState";

export interface LinkTrouble {
  status: PeerStatus;
  // What it means for the project on screen, as a sentence or two.
  why: string;
}

// A paired computer whose link is up but slow or not answering: its terminals
// lag or stall well before the link is given up on. Null while all is well, and
// once it is given up on, which has a page of its own.
export function linkTrouble(peer: PeerClient | undefined, alias: string): LinkTrouble | null {
  const link = peer?.connected ? peer.link : null;
  if (!peer || !link || link.health === "ok") return null;
  const status = peerStatus(peer);
  if (status.tone === "live") return null;
  if (status.updating)
    return { status, why: `lpm is being updated on ${alias}. Its terminals catch up once it answers again.` };
  const why =
    link.health === "silent"
      ? `${alias} isn't responding. Its terminals catch up once it answers, and lpm reconnects after a minute of silence.`
      : `The link to ${alias} is slow (${rttText(link.rttMs ?? 0)} round trip), so its terminals may lag.`;
  return { status, why };
}
