import { PeerSetEnabled } from "../../../bridge/commands";
import type { PeerClient, PeerHostDevice } from "../../peer/usePeerState";
import { autoSyncHint, canSyncNow, type SyncDiff } from "../../peer/usePeerSync";
import { MACHINE as M } from "../../machineWords";
import { usePeerRowActions } from "./usePeerRowActions";
import { MachineRowShell } from "./MachineRowShell";
import { AgentsBothLine } from "./AgentsBothLine";
import { ConfigSyncLine } from "./ConfigSyncLine";
import { DetailLine } from "./DetailLine";
import { DeviceStatus } from "./DeviceStatus";
import { KeepAwakeLink } from "./KeepAwakeLink";
import { MoreLink } from "./MoreLink";
import { RowLink } from "./RowLink";
import { RowLinks } from "./RowLinks";
import type { RowMenuItem } from "./RowMenu";
import { SECONDARY_BUTTON } from "../mobile/styles";

// A computer this one opens, and — when it opens this one too — that direction
// in the same row: two switches for what the two share, and the rest as links.
export function PeerMachineRow({
  peer,
  device,
  open,
  onToggle,
  hostEnabled,
  pairing,
  refresh,
  syncDiff,
  syncBusy,
  onSyncNow,
  onKeepInSync,
  onDisconnect,
  onRemoveAccess,
  onAllow,
  onPairAgain,
}: {
  peer: PeerClient;
  device: PeerHostDevice | null;
  open: boolean;
  onToggle: () => void;
  hostEnabled: boolean;
  // An invite is out already, so letting it open this one is pasting that there.
  pairing: boolean;
  refresh: () => Promise<void>;
  syncDiff: SyncDiff | undefined;
  syncBusy: string | null;
  onSyncNow: () => void;
  onKeepInSync: () => Promise<void>;
  onDisconnect: (peer: PeerClient) => void;
  onRemoveAccess: (device: PeerHostDevice) => void;
  onAllow: () => void;
  onPairAgain: () => void;
}) {
  const setEnabled = (on: boolean) => void PeerSetEnabled(peer.slug, on).then(refresh);
  const { name, live, status, quickAction, upkeep, rename, address, disconnect, removal, warning, dialogs } =
    usePeerRowActions({
      peer,
      onRemove: onDisconnect,
      refresh,
      onResume: () => setEnabled(true),
      onPairAgain,
    });
  const syncsItself = !!peer.autoSync && !autoSyncHint(peer);

  const more: RowMenuItem[] = [
    ...(canSyncNow(peer, syncDiff, syncBusy) && !syncsItself
      ? [{ label: "Sync config now…", onClick: onSyncNow }]
      : []),
    ...(!device && !pairing ? [{ label: `Let it open ${M.thisMachine}…`, onClick: onAllow }] : []),
    ...(peer.enabled ? [{ label: "Pause connection", onClick: () => setEnabled(false) }] : []),
    ...(device
      ? [{ label: `Stop it opening ${M.thisMachine}…`, destructive: true, onClick: () => onRemoveAccess(device) }]
      : []),
    ...address,
    ...upkeep,
    ...removal,
  ];

  return (
    <>
      <MachineRowShell
        name={name}
        badge={device ? "Both ways" : undefined}
        live={live}
        alignTop={warning}
        status={
          <>
            {status}
            {device && !live && (device.connected || device.lastSeen != null) && (
              <DeviceStatus hostEnabled={hostEnabled} connected={!!device.connected} nearby={false} seen={device} />
            )}
          </>
        }
        action={quickAction}
        open={open}
        onToggle={onToggle}
      >
        {peer.enabled ? (
          <>
            <AgentsBothLine name={name} peer={peer} device={device} hostEnabled={hostEnabled} />
            <ConfigSyncLine
              name={name}
              peer={peer}
              diff={syncDiff}
              checking={syncBusy === peer.slug}
              onTurnOn={onKeepInSync}
            />
          </>
        ) : (
          <DetailLine title="Paused" subtitle="Its projects don't show here, and nothing syncs.">
            <button type="button" onClick={() => setEnabled(true)} className={SECONDARY_BUTTON}>
              Resume
            </button>
          </DetailLine>
        )}
        <RowLinks>
          <RowLink {...rename} />
          {live && <KeepAwakeLink slug={peer.slug} name={name} />}
          {more.length > 0 && <MoreLink items={more} />}
          <RowLink {...disconnect} />
        </RowLinks>
      </MachineRowShell>
      {dialogs}
    </>
  );
}
