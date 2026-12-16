import type { PeerHostDevice } from "../../peer/usePeerState";
import { MachineRowShell } from "./MachineRowShell";
import { AgentsBothLine } from "./AgentsBothLine";
import { RowLink } from "./RowLink";
import { RowLinks } from "./RowLinks";
import { MACHINE as M } from "../../machineWords";

// A computer that opens this one, which this one doesn't open (yet).
export function DeviceMachineRow({
  device,
  open,
  onToggle,
  hostEnabled,
  onRemoveAccess,
  onPasteInvite,
}: {
  device: PeerHostDevice;
  open: boolean;
  onToggle: () => void;
  hostEnabled: boolean;
  onRemoveAccess: (device: PeerHostDevice) => void;
  onPasteInvite: () => void;
}) {
  const name = device.name || M.Noun;

  return (
    <MachineRowShell
      name={name}
      live={false}
      status={
        <p className="truncate text-[11px] text-[var(--text-muted)]">
          {hostEnabled
            ? `Can open ${M.thisMachine}'s projects from over there`
            : `Can open ${M.thisMachine} once Allow control is on`}
        </p>
      }
      open={open}
      onToggle={onToggle}
    >
      <AgentsBothLine name={name} peer={null} device={device} hostEnabled={hostEnabled} />
      <RowLinks>
        <RowLink label="Open its projects here…" onClick={onPasteInvite} />
        <RowLink label="Remove access…" destructive onClick={() => onRemoveAccess(device)} />
      </RowLinks>
    </MachineRowShell>
  );
}
