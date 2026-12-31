import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PeerHostCancelPairing, PeerHostStartPairing } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { MACHINE as M } from "../machineWords";
import type { PeerHostState } from "./usePeerState";

export type HostInvite = ReturnType<typeof useHostInvite>;

export interface InviteNote {
  text: string;
  failed: boolean;
}

// What cancelling left behind. Who can still reach this computer is the part
// that matters, so it always says how Allow control ended up.
export function cancelledText(withdrawn: boolean, enabled: boolean): string {
  if (!withdrawn)
    return `That invite was already used, cancelled or out of time. Allow control is ${enabled ? "on" : "off"}.`;
  return enabled
    ? `Invite cancelled. Allow control is still on, so other ${M.plural} can still ask to connect.`
    : "Invite cancelled. Allow control is off again.";
}

// The invite this computer hands out so another can open it, who used one, and what
// the last thing done to it came to.
export function useHostInvite({ host, refresh }: { host: PeerHostState; refresh: () => Promise<void> }) {
  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState<{ withdrawn: boolean; enabled: boolean } | null>(null);
  const [joinedIds, setJoinedIds] = useState<string[]>([]);
  const running = useRef(false);

  useEffect(
    () =>
      EventsOn("peer-invite-used", (used: { id?: string }) => {
        const id = used?.id;
        if (id) setJoinedIds((cur) => [...cur.filter((x) => x !== id), id]);
      }),
    [],
  );

  const clearNote = useCallback(() => {
    setFailure(null);
    setCancelled(null);
  }, []);
  const startOver = useCallback(() => {
    clearNote();
    setJoinedIds([]);
  }, [clearNote]);

  const once = useCallback(
    async (setBusy: (busy: boolean) => void, failed: string, act: () => Promise<void>) => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      clearNote();
      try {
        await act();
      } catch (err) {
        setFailure(`${failed}: ${String(err)}`);
      } finally {
        await refresh();
        running.current = false;
        setBusy(false);
      }
    },
    [refresh, clearNote],
  );

  const create = useCallback(
    () =>
      once(setCreating, "Couldn't create an invite", async () => {
        await PeerHostStartPairing();
      }),
    [once],
  );

  // Closing a pane never cancels a live invite; only this does.
  const cancel = useCallback(
    () =>
      once(setCancelling, "Couldn't cancel the invite", async () => {
        const left = (await PeerHostCancelPairing()) as { enabled?: boolean; inviteWithdrawn?: boolean } | null;
        if (left) setCancelled({ withdrawn: left.inviteWithdrawn !== false, enabled: !!left.enabled });
      }),
    [once],
  );

  // Only while it is still so: the switch may have been turned since.
  const settled = cancelled && !host.pairing && cancelled.enabled === host.enabled ? cancelled : null;
  const note: InviteNote | null = failure
    ? { text: failure, failed: true }
    : settled && { text: cancelledText(settled.withdrawn, settled.enabled), failed: false };

  // One whose access was removed since is no longer in.
  const joined = useMemo(
    () => joinedIds.flatMap((id) => host.devices.find((d) => d.id === id) ?? []),
    [joinedIds, host.devices],
  );

  return { creating, cancelling, note, joined, create, cancel, startOver };
}
