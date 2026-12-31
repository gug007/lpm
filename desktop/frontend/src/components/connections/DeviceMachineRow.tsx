import type { NearbyMac } from "../../peer/nearbyMacs";
import type { PeerHostDevice } from "../../peer/usePeerState";
import { MachineRowShell } from "./MachineRowShell";
import { AgentsBothLine } from "./AgentsBothLine";
import { DeviceStatus } from "./DeviceStatus";
import { RowLink } from "./RowLink";
import { RowLinks } from "./RowLinks";
import { NearbyAction } from "./NearbyAction";
import { NearbyStatus } from "./NearbyStatus";
import { MACHINE as M } from "../../machineWords";

// A computer that opens this one, which this one doesn't open (yet). One that is
// also on this network can be asked for the other direction right here.
export function DeviceMachineRow({
  device,
  open,
  onToggle,
  hostEnabled,
  nearby,
  askingName,
  onConnect,
  onCancelRequest,
  onRemoveAccess,
  onPasteInvite,
}: {
  device: PeerHostDevice;
  open: boolean;
  onToggle: () => void;
  hostEnabled: boolean;
  nearby?: NearbyMac;
  // Who is being asked to connect now; empty when nobody is.
  askingName: string;
  onConnect: (mac: NearbyMac) => void;
  onCancelRequest: () => void;
  onRemoveAccess: (device: PeerHostDevice) => void;
  onPasteInvite: () => void;
}) {
  const name = device.name || nearby?.name || M.Noun;
  const connected = !!device.connected;
  const idle = (
    <DeviceStatus hostEnabled={hostEnabled} connected={connected} nearby={!!nearby?.seen} seen={device} />
  );

  return (
    <MachineRowShell
      name={name}
      live={connected}
      status={nearby ? <NearbyStatus mac={nearby} name={name} idle={idle} /> : idle}
      action={
        nearby && (
          <NearbyAction
            mac={nearby}
            name={name}
            askingName={askingName}
            onConnect={() => onConnect(nearby)}
            onCancel={onCancelRequest}
          />
        )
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
