import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PeerAdd, ReadClipboardText } from "../../bridge/commands";
import { decodeInvite, type PeerInvite } from "./invite";
import { pairsBackNote, type PairsBack } from "./pairsBackNote";
import type { PeerClient, PeerHostState } from "./usePeerState";
import { useNearbyMacs } from "./useNearbyMacs";
import { usePairTry } from "./usePairTry";

export type PeerConnect = ReturnType<typeof usePeerConnect>;

export interface ClipboardInvite {
  raw: string;
  invite: PeerInvite;
}

// Empty alias → the host auto-names the peer after the remote machine.
const addPeer = (hosts: string[], port: number, code: string, fp?: string, opensThis = false) =>
  PeerAdd(hosts, port, code, "", fp, opensThis) as Promise<Paired | null>;

interface Paired {
  slug?: string;
  name?: string;
  // Whether it can open this computer too, when it was asked to.
  opensThis?: PairsBack;
}

// Every way to pair with another computer running lpm: an invite (pasted, typed
// in, or found in the clipboard), or asking one lpm found on this network to
// approve us. Each connect resolves to the new peer's slug, or null when it
// didn't pair, and why is then said where it was started: `error` for what was
// pasted or typed in, `clipboardError` for the clipboard's row, and a nearby
// machine's own row for a request to it.
export function usePeerConnect({
  peers,
  host,
  refresh,
  cancelOnUnmount = false,
}: {
  peers: PeerClient[];
  host: PeerHostState;
  refresh: () => Promise<void>;
  cancelOnUnmount?: boolean;
}) {
  const typed = usePairTry(refresh);
  const copied = usePairTry(refresh);
  const nearby = useNearbyMacs({ peers, devices: host.devices, refresh, cancelOnUnmount });
  const [clipboard, setClipboard] = useState<ClipboardInvite | null>(null);
  const dismissedRef = useRef<string | null>(null);
  const triedRef = useRef<string | null>(null);

  const { run: runTyped, fail: failTyped, clear: clearTyped, drop: dropTyped } = typed;
  const { run: runCopied, clear: clearCopied } = copied;
  const { connect: ask, clearFailures, searchFailed, searchAgain } = nearby;

  const connectInvite = useCallback(
    async (raw: string, opensThis = false): Promise<string | null> => {
      const invite = decodeInvite(raw);
      if (!invite) {
        failTyped("That isn't a complete invite.");
        return null;
      }
      clearCopied();
      return runTyped(async () => {
        const paired = await addPeer(invite.hosts, invite.port, invite.code, invite.fp, opensThis);
        const note = pairsBackNote(paired?.opensThis, paired?.name);
        if (note) toast.warning(note.title, { description: note.text, duration: 15000 });
        return paired;
      });
    },
    [runTyped, failTyped, clearCopied],
  );

  const connectManual = useCallback(
    (address: string, port: number, code: string) => {
      clearCopied();
      return runTyped(() => addPeer([address], port, code));
    },
    [runTyped, clearCopied],
  );

  const connectNearby = useCallback(
    (mac: Parameters<typeof ask>[0]) => {
      clearTyped();
      clearCopied();
      return ask(mac);
    },
    [ask, clearTyped, clearCopied],
  );

  // Add a Mac was opened or closed: what failed before says nothing about the
  // next try, and an answer still on its way has nowhere to be read. A request a
  // nearby machine is still showing goes on in the list.
  const startOver = useCallback(() => {
    dropTyped();
    clearCopied();
    clearFailures();
    if (searchFailed) searchAgain();
  }, [dropTyped, clearCopied, clearFailures, searchFailed, searchAgain]);

  // --- clipboard invite auto-detect -----------------------------------------
  const checkClipboard = useCallback(async () => {
    try {
      const raw = ((await ReadClipboardText()) as string) ?? "";
      const trimmed = raw.trim();
      if (trimmed !== triedRef.current) clearCopied();
      const invite = decodeInvite(trimmed);
      if (!invite) return void setClipboard(null);
      if (trimmed === dismissedRef.current) return void setClipboard(null);
      // Our own invite, just copied to the clipboard.
      if (host.pairing && invite.code === host.pairing.code) return void setClipboard(null);
      // Already connected to this machine.
      const dup = peers.some((p) => invite.hosts.includes(p.host) && p.port === invite.port);
      if (dup) return void setClipboard(null);
      setClipboard({ raw: trimmed, invite });
    } catch {
      /* clipboard unavailable — leave any prior offer as-is */
    }
  }, [host.pairing, peers, clearCopied]);

  useEffect(() => {
    void checkClipboard();
    const onFocus = () => void checkClipboard();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [checkClipboard]);

  const connectClipboard = useCallback(async () => {
    if (!clipboard) return;
    const { raw, invite } = clipboard;
    triedRef.current = raw;
    clearTyped();
    const slug = await runCopied(() => addPeer(invite.hosts, invite.port, invite.code, invite.fp));
    if (slug !== null) setClipboard((cur) => (cur?.raw === raw ? null : cur));
  }, [clipboard, runCopied, clearTyped]);

  const dismissClipboard = useCallback(() => {
    if (clipboard) dismissedRef.current = clipboard.raw;
    setClipboard(null);
    clearCopied();
  }, [clipboard, clearCopied]);

  return {
    adding: typed.busy,
    error: typed.error,
    clearError: typed.clear,
    nearby: nearby.macs,
    request: nearby.request,
    searchFailed,
    clipboard,
    clipboardBusy: copied.busy,
    clipboardError: copied.error,
    connectInvite,
    connectManual,
    connectNearby,
    cancelRequest: nearby.cancel,
    connectClipboard,
    dismissClipboard,
    startOver,
  };
}
