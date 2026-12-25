import { useEffect, useRef } from "react";
import { peerAlias, usePeerState } from "./usePeerState";

/** The paired computer `slug` is on, null for this one: its name, whether that is
 *  known yet, and `onBack` each time it comes back, so nobody has to click. */
export function useMachineBack(slug: string | null, onBack: () => void): { name: string | null; ready: boolean } {
  const { state, loaded } = usePeerState();
  const connected = !!slug && !!state.peers.find((p) => p.slug === slug)?.connected;

  const wasAway = useRef(false);
  useEffect(() => {
    if (!slug || !loaded) return;
    if (connected && wasAway.current) onBack();
    wasAway.current = !connected;
  }, [slug, loaded, connected, onBack]);

  return { name: slug && peerAlias(state.peers, slug), ready: !slug || loaded };
}
