import { peerNoun } from "../peer/platform";
import { peerAlias, usePeerState } from "../peer/usePeerState";
import { HERE } from "../store/videoSetup";
import { THIS_COMPUTER, type VideoSetupPlace } from "../videoSetup";

/** The computer a video setup is for: this one, or a paired one by its name. */
export function useVideoSetupPlace(computer: string): VideoSetupPlace {
  const { peers } = usePeerState().state;
  if (computer === HERE) return THIS_COMPUTER;
  const peer = peers.find((p) => p.slug === computer);
  return { name: peerAlias(peers, computer), mac: !peer || peerNoun(peer) === "Mac" };
}
