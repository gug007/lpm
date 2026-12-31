import type { PeerClient } from "../../peer/usePeerState";
import { usePeerSync } from "../../peer/usePeerSync";
import { GroupHeader, Group } from "./GroupedList";
import { SyncPreviewModal } from "./SyncPreviewModal";
import { SyncRow } from "./SyncRow";
import { MACHINE as M } from "../../machineWords";

// Config sync with Linux hosts. A computer in the one list keeps its sync in its
// own row; hosts sit in a list of their own, so their sync does too.
export function SyncSection({ peers }: { peers: PeerClient[] }) {
  const { diffs, busy, preview, syncNow, closePreview, compare, refreshAll } = usePeerSync(peers);

  return (
    <section className="mt-8">
      <GroupHeader>Config sync</GroupHeader>
      <Group>
        <p className="px-4 py-3 text-[12px] leading-relaxed text-[var(--text-muted)]">
          Mirror projects, global config, and settings between {M.thisMachine} and each host. The newer copy
          of each item wins, and a change on both keeps the newer one; local paths, accounts, and window
          layout stay per-machine.
        </p>
        {peers.map((p) => (
          <SyncRow
            key={p.slug}
            peer={p}
            diff={diffs[p.slug]}
            busy={busy}
            onSync={() => void syncNow(p)}
            onCompare={() => compare(p.slug)}
          />
        ))}
      </Group>

      <SyncPreviewModal
        open={preview !== null}
        slug={preview?.slug ?? ""}
        peerName={preview?.name ?? ""}
        items={preview?.items ?? []}
        inStep={preview?.inStep}
        onClose={closePreview}
        onSynced={() => void refreshAll()}
      />
    </section>
  );
}
