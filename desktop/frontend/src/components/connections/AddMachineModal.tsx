import { Modal } from "../ui/Modal";
import type { NearbyMac } from "../../peer/nearbyMacs";
import type { PeerConnect } from "../../peer/usePeerConnect";
import type { HostInvite } from "../../peer/useHostInvite";
import type { PeerClient, PeerHostDevice, PeerHostState } from "../../peer/usePeerState";
import { Group, GroupHeader, Row } from "./GroupedList";
import { NearbyMacRow } from "./NearbyMacRow";
import { NoNearbyRow } from "./NoNearbyRow";
import { AddMacPanel } from "./AddMacPanel";
import { InviteJoinedRow } from "./InviteJoinedRow";
import { InviteNoteLine } from "./InviteNoteLine";
import { PairErrorLine } from "./PairErrorLine";
import { PairingInviteRow } from "./PairingInviteRow";
import { SECONDARY_BUTTON } from "../mobile/styles";
import { isMac } from "../../platform";
import { MACHINE as M } from "../../machineWords";

// Every way to add a computer, in the order people reach for them: one found on
// this network, then an invite either way: this one opening that one (or both at
// once, with the box under the invite), and that one opening this one.
export function AddMachineModal({
  open,
  focusInvite,
  again,
  onClose,
  connect,
  onPaired,
  host,
  refresh,
  invite,
  onRemoveAccess,
}: {
  open: boolean;
  // Start in the invite field, for someone who came here to paste one.
  focusInvite: boolean;
  // The one to pair with again: it stopped accepting this computer.
  again: PeerClient | null;
  onClose: () => void;
  connect: PeerConnect;
  // Wraps an invite attempt: resolves whether it paired, closing the dialog when it did.
  onPaired: (attempt: Promise<string | null>) => Promise<boolean>;
  host: PeerHostState;
  refresh: () => Promise<void>;
  invite: HostInvite;
  onRemoveAccess: (device: PeerHostDevice) => void;
}) {
  const wanted = connect.nearby.find((m) => m.again && m.id === again?.hostId);
  const nearby = wanted ? [wanted, ...connect.nearby.filter((m) => m !== wanted)] : connect.nearby;
  const againName = again && (again.alias || again.host);

  const nearbyRow = (mac: NearbyMac) => (
    <NearbyMacRow
      key={mac.id}
      mac={mac}
      hostEnabled={host.enabled}
      askingName={connect.request?.mac.name ?? ""}
      onConnect={() => void onPaired(connect.connectNearby(mac))}
      onCancel={connect.cancelRequest}
    />
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      zIndexClassName="z-[60]"
      contentClassName="max-h-[85vh] w-[480px] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-6 shadow-xl"
    >
      <h3 className="text-base font-semibold text-[var(--text-primary)]">
        {againName ? `Pair with ${againName} again` : isMac ? "Add a Mac" : "Add a computer"}
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
        {!againName
          ? `Connect ${M.thisMachine} to ${M.anotherMachine} running lpm, one way or both.`
          : wanted
            ? `It no longer accepts ${M.thisMachine}. Connect here, then accept on ${againName}.`
            : `It no longer accepts ${M.thisMachine}. Paste a new invite from ${againName}.`}
      </p>

      <GroupHeader className="mt-5">On this network</GroupHeader>
      <Group>
        {nearby.length > 0 ? (
          nearby.map(nearbyRow)
        ) : (
          <NoNearbyRow searchFailed={connect.searchFailed} offline={host.lanHost === null} refresh={refresh} />
        )}
      </Group>

      <GroupHeader className="mt-5">Open its projects here</GroupHeader>
      <Group>
        <AddMacPanel
          busy={connect.adding}
          focusInvite={focusInvite}
          controlOn={host.enabled}
          onEdit={connect.clearError}
          onInvite={(raw, both) => onPaired(connect.connectInvite(raw, both))}
          onManual={(address, port, code) => onPaired(connect.connectManual(address, port, code))}
        />
      </Group>
      {connect.error && <PairErrorLine text={connect.error} />}

      <GroupHeader className="mt-5">Let it open {M.thisMachine}</GroupHeader>
      <Group>
        {invite.joined.map((d) => (
          <InviteJoinedRow key={d.id} device={d} onRemove={() => onRemoveAccess(d)} />
        ))}
        {host.pairing ? (
          <PairingInviteRow
            pairing={host.pairing}
            cancelTurnsOff={!!host.cancelTurnsControlOff}
            cancelling={invite.cancelling}
            onCancel={() => void invite.cancel()}
          />
        ) : (
          <Row>
            <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
              Create a one-time invite, then paste it on {M.otherMachine}.
              {!host.enabled &&
                ` It also turns on Allow control, so other ${M.plural} on this network can ask to connect.`}
            </p>
            <button
              type="button"
              onClick={() => void invite.create()}
              disabled={invite.creating}
              className={SECONDARY_BUTTON}
            >
              {invite.creating ? "Preparing…" : "Create invite"}
            </button>
          </Row>
        )}
      </Group>
      {invite.note && <InviteNoteLine note={invite.note} />}

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-md bg-[var(--text-primary)] px-3 py-1.5 text-xs font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-85"
        >
          Done
        </button>
      </div>
    </Modal>
  );
}
