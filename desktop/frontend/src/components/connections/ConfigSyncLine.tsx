import { PeerSetAutoSync } from "../../../bridge/commands";
import { sharedWords } from "../../peer/platform";
import type { PeerClient } from "../../peer/usePeerState";
import { canKeepInSync, configSyncSummary, skippedSkillsText, type SyncDiff } from "../../peer/usePeerSync";
import { Toggle } from "../ui/Toggle";
import { DetailLine } from "./DetailLine";
import { useSaving } from "./useSaving";

// Whether two computers keep the same lpm config. Turning it on goes through
// `onTurnOn`, which shows what the first sync would change when they differ.
export function ConfigSyncLine({
  name,
  peer,
  diff,
  checking,
  onTurnOn,
}: {
  name: string;
  peer: PeerClient;
  diff: SyncDiff | undefined;
  checking: boolean;
  onTurnOn: () => Promise<void>;
}) {
  const { busy, run } = useSaving("Couldn't change config sync");
  const on = !!peer.autoSync;
  const skipped = on ? skippedSkillsText(diff?.skippedSkills) : null;
  const { noun, plural } = sharedWords(peer);
  const title = `Same config on both ${plural}`;

  return (
    <DetailLine
      title={title}
      subtitle={
        <>
          <p>{configSyncSummary(peer, diff, name, noun)}</p>
          {skipped && <p>{skipped}</p>}
        </>
      }
    >
      <Toggle
        enabled={on}
        aria-label={title}
        disabled={busy || checking || (!on && !canKeepInSync(peer))}
        onChange={(next) => void run(() => (next ? onTurnOn() : PeerSetAutoSync(peer.slug, false)))}
      />
    </DetailLine>
  );
}
