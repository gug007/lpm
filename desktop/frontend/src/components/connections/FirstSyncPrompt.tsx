import { useEffect, useRef, useState } from "react";
import { PeerSetAutoSync } from "../../../bridge/commands";
import type { PeerClient } from "../../peer/usePeerState";
import { canKeepInSync, compareConfig } from "../../peer/usePeerSync";
import { SyncPreviewModal, type SyncItem } from "./SyncPreviewModal";
import { useSaving } from "./useSaving";

interface Asking {
  slug: string;
  name: string;
  // Null while the two are still being compared.
  items: SyncItem[] | null;
}

// Computers keep the same config unless told not to, but the first sync with one
// replaces things on both, so it shows what would change and waits for a yes.
// Mounted at the app root: a computer can be added, or come back, from any
// screen. Two that already match just start. Asked once; either answer is kept.
export function FirstSyncPrompt({ peers }: { peers: PeerClient[] }) {
  const [asking, setAsking] = useState<Asking | null>(null);
  const { run } = useSaving("Couldn't change config sync");
  // Once per connection, so a comparison that fails isn't repeated in a loop.
  const looked = useRef(new Set<string>());

  useEffect(() => {
    for (const p of peers) if (!p.connected) looked.current.delete(p.slug);
    if (asking) return;
    const peer = peers.find((p) => p.autoSyncOffer && canKeepInSync(p) && !looked.current.has(p.slug));
    if (!peer) return;
    const { slug } = peer;
    looked.current.add(slug);
    setAsking({ slug, name: peer.alias || peer.host, items: null });
    const show = (items: SyncItem[]) =>
      setAsking((cur) => (cur?.slug !== slug ? cur : items.length > 0 ? { ...cur, items } : null));
    compareConfig(slug)
      .then(async ({ items }) => {
        if (items.length === 0) await PeerSetAutoSync(slug, true);
        show(items);
      })
      .catch(() => show([]));
  }, [peers, asking]);

  // Answered on the other computer, or gone: nothing left to ask here. A sync
  // from here moves `lastSyncAt`, and its result stays up.
  const peer = asking && peers.find((p) => p.slug === asking.slug);
  const settled = asking !== null && (!peer || (!peer.autoSyncOffer && !peer.lastSyncAt));
  useEffect(() => {
    if (settled) setAsking(null);
  }, [settled]);

  const slug = asking?.slug ?? "";
  return (
    <SyncPreviewModal
      open={!!asking?.items}
      keeps
      slug={slug}
      peerName={asking?.name ?? ""}
      items={asking?.items ?? []}
      onClose={(synced) => {
        setAsking(null);
        if (!synced) void run(() => PeerSetAutoSync(slug, false));
      }}
    />
  );
}
