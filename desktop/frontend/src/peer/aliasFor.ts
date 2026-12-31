import { PeerState } from "../../bridge/commands";
import { peerAlias, type PeerStateShape } from "./usePeerState";

/** What its owner calls a paired computer, for words said outside a component. */
export async function aliasFor(slug: string): Promise<string> {
  try {
    const state = (await PeerState()) as PeerStateShape | null;
    return peerAlias(state?.peers ?? [], slug);
  } catch {
    return peerAlias([], slug);
  }
}
