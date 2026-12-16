import { useEffect, useState } from "react";
import { watchConnectedPeers } from "../peer/route";

// What this computer calls the connected one with this slug, or null while it
// isn't connected.
export function usePeerAlias(slug: string | null): string | null {
  const [alias, setAlias] = useState<string | null>(null);
  useEffect(() => {
    if (!slug) return;
    return watchConnectedPeers((peers) => setAlias(peers.find((p) => p.slug === slug)?.alias ?? null));
  }, [slug]);
  return alias;
}
