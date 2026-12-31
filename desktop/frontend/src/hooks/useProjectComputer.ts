import { useEffect, useState } from "react";
import { peerSlugOf } from "../peer/markers";
import { watchConnectedPeers, type ConnectedPeer } from "../peer/route";

/** The connected computer a project is on, null for one on this computer. */
export function useProjectComputer(projectName: string): ConnectedPeer | null {
  const slug = peerSlugOf(projectName);
  const [computer, setComputer] = useState<ConnectedPeer | null>(null);
  useEffect(() => {
    if (!slug) return setComputer(null);
    return watchConnectedPeers((peers) => {
      const found = peers.find((p) => p.slug === slug);
      if (found) setComputer((cur) => (cur?.alias === found.alias && cur.server === found.server ? cur : found));
    });
  }, [slug]);
  return computer;
}
