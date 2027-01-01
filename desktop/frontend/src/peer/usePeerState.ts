import { useCallback, useEffect, useState } from "react";
import { PeerState } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import type { UpdateChannel } from "../store/settings";
import { MACHINE } from "../machineWords";
import type { HostZone } from "../hostZone";
import type { MacUpdateWait } from "./macUpdate";
import type { SshTarget } from "./sshTarget";

export type AgentFilesAccess = "off" | "read" | "write";
export type AgentFilesScope = "projects" | "home";

export interface PeerHostDevice {
  id: string;
  name: string;
  // What its agents may copy on this machine (`lpm cp` over there).
  agentFiles?: AgentFilesAccess;
  agentScope?: AgentFilesScope;
  // ...and whether they may run commands here (`lpm exec --on` over there).
  agentRun?: boolean;
  // "macos" / "linux" / "windows". Empty for a device paired before platforms
  // were reported.
  platform?: string;
  // The device's own hostId, so a machine paired both ways lists once. Empty
  // until that machine pairs or connects with a build that sends it.
  hostId?: string;
  // Whether it is connected here right now.
  connected?: boolean;
  createdAt?: number;
  // Last connect or disconnect, in ms; 0 when not seen since pairing. Null for one
  // paired before lpm kept it, until it connects again.
  lastSeen?: number | null;
}

export interface PeerHostPairing {
  code: string;
  port: number;
  hosts: string[];
  fp?: string;
  // When it stops working, in ms.
  expiresAt?: number;
}

export interface PeerPairRequest {
  id: string;
  name: string;
  sas: string;
}

export interface PeerHostState {
  enabled: boolean;
  port: number;
  running: boolean;
  // Up only for the guests of a tab shared from here, with control off.
  guestsOnly: boolean;
  hostId: string;
  // This machine's address on the local network, when it has one.
  lanHost?: string | null;
  pairing: PeerHostPairing | null;
  // Creating that invite is what turned control on, so cancelling it turns it off.
  cancelTurnsControlOff?: boolean;
  devices: PeerHostDevice[];
  pairRequests: PeerPairRequest[];
}

export interface PeerLink {
  health: "ok" | "slow" | "silent";
  rttMs: number | null;
  waitingSecs: number | null;
}

// Why SSH refuses a server's identity. Another one than this computer saved:
// `command` removes the saved one when run here, null when it can't be written
// safely. Or none saved, as once that command ran.
export type SshIdentity = { kind: "changed"; command: string | null } | { kind: "unknown" };

export interface PeerClient {
  slug: string;
  alias: string;
  host: string;
  port: number;
  hostId?: string;
  enabled: boolean;
  connected: boolean;
  // The live connection runs over Tailscale (built-in or the app).
  overTailscale?: boolean;
  // Its address when lpm found it at a new one, while that connection lasts.
  foundAt?: string | null;
  // How the live connection is doing: its last ping's round trip, and how long a
  // ping has gone unanswered. Absent while disconnected and from older builds.
  link?: PeerLink | null;
  supportsSync?: boolean;
  supportsSync2?: boolean;
  // The peer's build can hand its working state over ("Bring changes").
  supportsGitBring?: boolean;
  // ...and answer the cheap fingerprint a followed project polls for.
  supportsGitFollow?: boolean;
  // ...and list, send and take the files of its projects (Sync Ignored Files).
  supportsIgnoredSync?: boolean;
  // The peer's build can take an attached file in chunks rather than one frame,
  // which is what lifts the 8 MB cap on sending it a file.
  supportsFileUpload?: boolean;
  // ...and put one into a folder of a project there, from its Files tab.
  supportsFilePut?: boolean;
  // The peer's build serves a video's byte ranges, so its videos preview here.
  supportsMediaRange?: boolean;
  // ...and an audio file's too, so its audio plays here.
  supportsMediaAudio?: boolean;
  // The peer's lpm installs its own updates when this Mac asks (a Mac).
  supportsSelfUpdate?: boolean;
  // ...and says first what that would stop there, and can wait for it.
  supportsUpdateReview?: boolean;
  // The update waiting there for that work to end.
  updateWait?: MacUpdateWait | null;
  // The releases it updates to.
  updateChannel?: UpdateChannel;
  // The peer's build shares its own settings, so they can be changed from here.
  supportsHostSettings?: boolean;
  // The peer's build shares its sidebar folders, so its section shows and files
  // into them.
  supportsHostFolders?: boolean;
  // ...and keeps which of them are folded, so they fold on every Mac at once.
  supportsHostFolderFolds?: boolean;
  // ...and takes its shared automations (several projects, all, or none) from here.
  supportsHostJobs?: boolean;
  // ...and fills skills into their prompts.
  supportsJobSkills?: boolean;
  // ...and take a Claude session handed to it, and give one back.
  supportsHandoff?: boolean;
  // ...a Codex or OpenCode one too, as its session memory.
  supportsHandoffMemory?: boolean;
  // ...and opens its web servers on this Mac's localhost (porttunnel.rs).
  supportsPortTunnel?: boolean;
  // ...and lets this Mac share its tabs and let their guests in (tabshare/machines.rs).
  supportsTabShare?: boolean;
  // ...and lets this Mac's agents copy files there (`lpm cp`), as far as it allows.
  supportsAgentFiles?: boolean;
  agentFiles?: AgentFilesAccess | null;
  agentScope?: AgentFilesScope | null;
  // ...and runs this Mac's agents' commands (`lpm exec --on`), when it allows.
  supportsAgentExec?: boolean;
  agentRun?: boolean | null;
  // A new worktree there can start on a branch picked for it.
  supportsWorktreeFrom?: boolean;
  // It can be set up for videos from here.
  supportsVideoSetup?: boolean;
  // Its terminals and agents keep running when lpm there restarts.
  keepsTerminals?: boolean;
  pinned?: boolean;
  lastSyncAt?: number;
  lastError?: string;
  autoSync?: boolean;
  // The two never synced and nobody has chosen yet: ask before the first one.
  autoSyncOffer?: boolean;
  // Reachability over SSH, when this peer is behind a forward: `sshHost` is the
  // destination and `tunnel` is up/connecting/down. Reported apart from
  // `connected` because a dead forward and a dead host look identical and are
  // fixed differently.
  sshHost?: string;
  tunnel?: string;
  // ...the whole of where that goes, port and key too.
  sshTarget?: SshTarget | null;
  // Set while SSH refuses it over its identity.
  sshIdentity?: SshIdentity | null;
  // The lpm the far end reports, re-read on every connect. A Linux host never
  // self-updates (the updater is macOS-only), so this is the only way to know it
  // has drifted behind this Mac.
  version?: string;
  // An install this app is running there, and what the last automatic one
  // failed with. Set for automatic updates too, which no row started.
  updating?: boolean;
  updateError?: string;
  // It went quiet but said how to wake it from sleep, whether lpm is doing that
  // now, and whether a minute of it got no answer (peerclient/wake.rs).
  canWake?: boolean;
  waking?: boolean;
  wakeFailed?: boolean;
  // What the other end runs ("macos" / "linux" / "windows"), re-reported on every
  // connect. Empty until its next connect for an entry paired before hosts sent
  // it — treat unknown as a Mac, never as Linux.
  platform?: string;
  // Whether nobody is at the machine: a Linux host rather than someone's
  // desktop. null from a build that predates it, where Linux always meant a host
  // (see peer/platform.ts).
  headless?: boolean | null;
  // The time zone its automations run by. null until a build that reports it
  // connects.
  timeZone?: HostZone | null;
}

export interface DiscoveredPeer {
  id: string;
  name: string;
  hosts: string[];
  port: number;
  dev: boolean;
}

export interface PeerStateShape {
  host: PeerHostState;
  peers: PeerClient[];
}

export const DEFAULT_PEER_STATE: PeerStateShape = {
  host: {
    enabled: false,
    port: 8766,
    running: false,
    guestsOnly: false,
    hostId: "",
    pairing: null,
    devices: [],
    pairRequests: [],
  },
  peers: [],
};

/// The display name a peer is known by, for copy that names the other Mac.
export function peerAlias(peers: PeerClient[], slug: string): string {
  const peer = peers.find((p) => p.slug === slug);
  return peer?.alias || peer?.host || MACHINE.anotherMachine;
}

/// Every peer's display name, keyed by slug, for views that label many at once.
export function peerAliasMap(peers: PeerClient[]): Record<string, string> {
  return Object.fromEntries(peers.map((p) => [p.slug, p.alias || p.host || MACHINE.anotherMachine]));
}

const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 8_000;

// Live peer configuration + connection status for both roles. Refreshes on
// `peer-state-changed`, emitted whenever a connection or the config changes, and
// on `peer-devices-changed`, when a computer that opens this one comes or goes.
// `loaded` turns true on the first successful read and stays true: until then
// the empty peer list is "not known yet", not "no Mac is paired", and a caller
// that prunes per-peer state must wait for it.
export function usePeerState(): {
  state: PeerStateShape;
  loaded: boolean;
  refresh: () => Promise<void>;
} {
  const [state, setState] = useState<PeerStateShape>(DEFAULT_PEER_STATE);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async (): Promise<boolean> => {
    try {
      const s = (await PeerState()) as PeerStateShape;
      setState({
        host: { ...DEFAULT_PEER_STATE.host, ...(s?.host ?? {}) },
        peers: s?.peers ?? [],
      });
      setLoaded(true);
      return true;
    } catch {
      /* peer server may be starting; keep last known */
      return false;
    }
  }, []);

  const refresh = useCallback(async () => {
    await load();
  }, [load]);

  // Retry until the first load lands. A single shot would be enough only if
  // something else eventually corrected it, and nothing does: `peer-state-changed`
  // fires when a connection CHANGES, and after a webview reload every peer is
  // already up. One failed call would otherwise leave this window believing no Mac
  // is paired for as long as the page lives — no remote section in the sidebar at
  // all, since a peer with no section and no connection renders nothing.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const attempt = (wait: number) => {
      void load().then((ok) => {
        if (ok || cancelled) return;
        timer = setTimeout(() => attempt(Math.min(wait * 2, RETRY_MAX_MS)), wait);
      });
    };
    attempt(RETRY_MIN_MS);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [load]);

  useEffect(() => {
    const offs = ["peer-state-changed", "peer-devices-changed"].map((name) => EventsOn(name, () => void load()));
    return () => offs.forEach((off) => off());
  }, [load]);

  return { state, loaded, refresh };
}
