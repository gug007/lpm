import { useCallback, useRef, useState } from "react";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { DisconnectPeerDialog } from "./DisconnectPeerDialog";
import { PeerHostRevokeDevice, PeerRemove } from "../../../bridge/commands";
import type { PeerClient, PeerHostDevice, PeerHostState } from "../../peer/usePeerState";
import { usePeerConnect } from "../../peer/usePeerConnect";
import { useHostInvite } from "../../peer/useHostInvite";
import { usePeerSync } from "../../peer/usePeerSync";
import { machineEntries, nearbyAlone } from "../../peer/machineEntries";
import { connectsOnlyToMacs, peerNoun } from "../../peer/platform";
import { rowProps } from "../../settings-registry";
import { Group, GroupHeader } from "./GroupedList";
import { PeerMachineRow } from "./PeerMachineRow";
import { DeviceMachineRow } from "./DeviceMachineRow";
import { PairingInviteRow } from "./PairingInviteRow";
import { ClipboardInviteRow } from "./ClipboardInviteRow";
import { NearbyMacRow } from "./NearbyMacRow";
import { InviteNoteLine } from "./InviteNoteLine";
import { PairErrorLine } from "./PairErrorLine";
import { AddRow } from "./AddRow";
import { AddMachineModal } from "./AddMachineModal";
import { SyncPreviewModal } from "./SyncPreviewModal";
import { isMac } from "../../platform";
import { MACHINE as M } from "../../machineWords";

// Every computer in one list, one row each whichever way they connect: the ones
// this one opens, the ones that open this one, and the ones that do both. New
// ones join at the end — found nearby, from the clipboard, or from Add a Mac.
export function MachinesSection({
  macs,
  peers,
  host,
  refresh,
  cancelPairingOnLeave = false,
}: {
  macs: PeerClient[];
  peers: PeerClient[];
  host: PeerHostState;
  refresh: () => Promise<void>;
  cancelPairingOnLeave?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<"any" | "invite" | null>(null);
  const [disconnecting, setDisconnecting] = useState<PeerClient | null>(null);
  const [revoking, setRevoking] = useState<PeerHostDevice | null>(null);
  const connect = usePeerConnect({ peers, host, refresh, cancelOnUnmount: cancelPairingOnLeave });
  const invite = useHostInvite({ host, refresh });
  // Comparing reads every project and skill on both, so only for the open row.
  const sync = usePeerSync(macs.filter((p) => p.slug === open));
  const entries = machineEntries(macs, host.devices, connect.nearby);
  const pairing = !!host.pairing;

  // Opening and closing Add a Mac both start from nothing: what an earlier try
  // or invite came to isn't about the next one.
  const visit = useRef(0);
  const { startOver } = connect;
  const { clearNote } = invite;
  const showAdd = useCallback(
    (next: "any" | "invite" | null) => {
      visit.current++;
      startOver();
      clearNote();
      setAdding(next);
    },
    [startOver, clearNote],
  );

  // A computer that pairs closes Add a Mac; one that fails leaves it open with
  // what was typed. One that pairs after it was closed leaves a later visit alone.
  const closeOnPair = async (attempt: Promise<string | null>) => {
    const from = visit.current;
    const paired = (await attempt) !== null;
    if (paired && visit.current === from) showAdd(null);
    return paired;
  };

  const askingName = connect.request?.mac.name ?? "";
  const toggle = (key: string) => setOpen((cur) => (cur === key ? null : key));
  const pasteInvite = () => {
    setOpen(null);
    showAdd("invite");
  };
  const disconnectKeepsAccess =
    !!disconnecting && entries.some((e) => e.peer?.slug === disconnecting.slug && e.device);

  return (
    <section className="mt-8" data-settings-row={rowProps("connections.sync").id}>
      <GroupHeader>{connectsOnlyToMacs(macs, isMac) ? "Your Macs" : "Your computers"}</GroupHeader>
      <Group>
        {entries.map(({ key, peer, device, nearby }) =>
          peer ? (
            <PeerMachineRow
              key={key}
              peer={peer}
              device={device}
              open={open === key}
              onToggle={() => toggle(key)}
              hostEnabled={host.enabled}
              pairing={pairing}
              refresh={refresh}
              syncDiff={sync.diffs[peer.slug]}
              syncBusy={sync.busy}
              onSyncNow={() => void sync.syncNow(peer)}
              onKeepInSync={() => sync.syncNow(peer, true)}
              onDisconnect={setDisconnecting}
              onRemoveAccess={setRevoking}
              onAllow={() => void invite.create()}
              onPairAgain={pasteInvite}
            />
          ) : (
            device && (
              <DeviceMachineRow
                key={key}
                device={device}
                open={open === key}
                onToggle={() => toggle(key)}
                hostEnabled={host.enabled}
                nearby={nearby}
                askingName={askingName}
                onConnect={(mac) => void connect.connectNearby(mac)}
                onCancelRequest={connect.cancelRequest}
                onRemoveAccess={setRevoking}
                onPasteInvite={pasteInvite}
              />
            )
          ),
        )}

        {host.pairing && (
          <PairingInviteRow
            pairing={host.pairing}
            cancelTurnsOff={!!host.cancelTurnsControlOff}
            cancelling={invite.cancelling}
            onCancel={() => void invite.cancel()}
          />
        )}

        {connect.clipboard && (
          <ClipboardInviteRow
            invite={connect.clipboard.invite}
            busy={connect.clipboardBusy}
            onConnect={() => void connect.connectClipboard()}
            onDismiss={connect.dismissClipboard}
          />
        )}

        {nearbyAlone(entries, connect.nearby).map((m) => (
          <NearbyMacRow
            key={m.id}
            mac={m}
            hostEnabled={host.enabled}
            askingName={askingName}
            onConnect={() => void connect.connectNearby(m)}
            onCancel={connect.cancelRequest}
          />
        ))}

        <AddRow
          title={isMac ? "Add a Mac" : "Add a computer"}
          action={isMac ? "Add Mac…" : "Add computer…"}
          description={
            entries.length === 0 && !host.pairing
              ? `Nothing connected yet. Open ${M.anotherMachine}'s projects here, or let it open yours.`
              : "Paste the invite it created, or create one for it."
          }
          onClick={() => showAdd("any")}
        />
      </Group>

      {connect.clipboardError && <PairErrorLine text={connect.clipboardError} />}
      {invite.note && !adding && <InviteNoteLine note={invite.note} />}

      <AddMachineModal
        open={adding !== null}
        focusInvite={adding === "invite"}
        onClose={() => showAdd(null)}
        connect={connect}
        onPaired={closeOnPair}
        host={host}
        refresh={refresh}
        invite={invite}
      />
      <DisconnectPeerDialog
        open={disconnecting !== null}
        name={disconnecting?.alias || disconnecting?.host || ""}
        noun={disconnecting ? peerNoun(disconnecting) : "Mac"}
        keepsAccess={disconnectKeepsAccess}
        onCancel={() => setDisconnecting(null)}
        onConfirm={() => {
          if (disconnecting) void PeerRemove(disconnecting.slug).then(refresh);
          setDisconnecting(null);
        }}
      />
      <ConfirmDialog
        open={revoking !== null}
        title={`Remove access for ${revoking?.name || M.Noun}`}
        variant="destructive"
        confirmLabel="Remove access"
        body={
          <>
            Stop letting{" "}
            <span className="font-medium text-[var(--text-primary)]">{revoking?.name || M.Noun}</span>{" "}
            open {M.thisMachine}? {M.ThisMachine} is removed there too, and it will need a new invite to
            open {M.thisMachine} again.
          </>
        }
        onCancel={() => setRevoking(null)}
        onConfirm={() => {
          if (revoking) void PeerHostRevokeDevice(revoking.id).finally(refresh);
          setRevoking(null);
        }}
      />
      <SyncPreviewModal
        open={sync.preview !== null}
        slug={sync.preview?.slug ?? ""}
        peerName={sync.preview?.name ?? ""}
        items={sync.preview?.items ?? []}
        keeps={sync.preview?.keeps}
        onClose={sync.closePreview}
        onSynced={() => void sync.refreshAll()}
      />
    </section>
  );
}
