import { MACHINE } from "../machineWords";
import { type DialFailure, dialFailure } from "./dialFailure";
import { peerNoun } from "./platform";
import { shortStatus } from "./shortStatus";
import type { PeerClient, SshIdentity } from "./usePeerState";

export type StatusTone = "live" | "pending" | "error" | "off";

export interface PeerStatus {
  tone: StatusTone;
  text: string;
  // The same in a few words, for a line that can't hold the whole sentence.
  short: string;
  // The original message behind a rewritten one, for the row's tooltip. Empty
  // when the text already is the whole story.
  detail: string;
  // Still connected but not answering, so a Reconnect is worth offering even
  // though nothing has failed yet.
  reconnect?: boolean;
  // It may only be asleep, and lpm can wake it: not tried yet, being woken now,
  // or a minute of it got no answer.
  wake?: "offer" | "waking" | "failed";
  // SSH refuses the server over its identity: someone may be in between, so what
  // to check comes before any retry.
  identity?: SshIdentity;
  // lpm is being updated there, which takes it away for a moment.
  updating?: boolean;
  // Why its last automatic update failed, while it is otherwise fine.
  updateFailed?: string;
}

const TONE_COLORS: Record<StatusTone, string> = {
  live: "var(--accent-green)",
  pending: "var(--accent-amber)",
  error: "var(--accent-red)",
  off: "var(--text-muted)",
};

export function toneColor(tone: StatusTone): string {
  return TONE_COLORS[tone];
}

const DIAL_TEXT: Record<DialFailure, string> = {
  silent: "Not responding — it may be asleep or on another network",
  refused: "Refused the connection — lpm may not be running there",
  offNetwork: "Can't be reached from this network",
  unresolved: "That address doesn't resolve",
};

// A failure reaches us as whatever the socket, TLS stack, or SSH said, and
// "Operation timed out (os error 60)" tells nobody which machine to go look at
// or what to do about it. Rewrite the ones we recognize into what the user can
// act on; anything else stays verbatim, because a wrong guess about an unknown
// failure is worse than the raw text.
export function humanizeError(raw: string): string {
  const s = raw.toLowerCase();
  if (!s.trim()) return "Not connected";
  const dial = dialFailure(s);
  if (dial) return DIAL_TEXT[dial];
  if (s.includes("certificate") || s.includes("fingerprint") || s.includes("handshake"))
    return "Its identity doesn't match what we paired with";
  if (s.includes("unauthorized") || s.includes("auth failed") || s.includes("401"))
    return "No longer authorized — pair again";
  if (s.includes("connection reset") || s.includes("os error 54")) return "The connection dropped";
  if (s.includes("permission denied") && s.includes("publickey"))
    return "SSH refused the key for this server";
  return raw;
}

// One vocabulary for every place a machine's state is shown. A peer behind an SSH
// forward has two ways to be unreachable, and calling both of them "offline"
// sends the user to look at the wrong machine — so only speak about the tunnel
// while it is actually the thing that's wrong.
export function peerStatus(peer: PeerClient): PeerStatus {
  const { short, ...status } = longStatus(peer);
  return { ...status, short: short ?? shortStatus(status.text) };
}

type LongStatus = Omit<PeerStatus, "short"> & { short?: string };

function longStatus(peer: PeerClient): LongStatus {
  if (!peer.enabled) return { tone: "off", text: "Paused · its projects don't show here", short: "Paused", detail: "" };
  if (peer.updating) return { tone: "pending", text: "Updating lpm…", detail: "", updating: true };
  if (peer.connected) return connectedStatus(peer);
  if (peer.sshIdentity) return refusedIdentity(peer, peer.sshIdentity);
  if (peer.waking) return { tone: "pending", text: "Waking it…", detail: "", wake: "waking" };
  if (peer.wakeFailed) {
    const detail = `It didn't answer within a minute. ${wakeHint(peer.platform)}`;
    return { tone: "error", text: "Didn't wake", detail, wake: "failed" };
  }
  const status = awayStatus(peer);
  return canBeAsleep(peer) ? { ...status, wake: "offer" } : status;
}

function refusedIdentity(peer: PeerClient, identity: SshIdentity): LongStatus {
  const [text, short] =
    identity.kind === "changed"
      ? [`Not connected: this ${peerNoun(peer)}'s identity changed`, "Identity changed"]
      : [`Not connected: check this ${peerNoun(peer)}'s identity first`, "Check its identity"];
  return { tone: "error", text, short, detail: peer.lastError ?? "", identity };
}

// Whether it going quiet looks like sleep: something that answers, if only to
// refuse, is awake.
function canBeAsleep(peer: PeerClient): boolean {
  const asleep = /timed out|timeout|host is down|did not properly respond|no route to host|unreachable|nodename|lookup/i;
  return !!peer.canWake && (!peer.lastError || asleep.test(peer.lastError));
}

function wakeHint(platform?: string): string {
  return platform === "macos"
    ? "It may be shut down or running on battery, or Wake for network access may be off in its Battery or Energy settings."
    : "It may be shut down or running on battery, or its network card may not be set to wake it.";
}

function awayStatus(peer: PeerClient): LongStatus {
  if (peer.sshHost) {
    if (peer.tunnel === "connecting")
      return { tone: "pending", text: `Connecting over SSH to ${peer.sshHost}…`, short: "Connecting…", detail: "" };
    if (peer.tunnel !== "up")
      return peer.lastError
        ? { tone: "error", text: humanizeError(peer.lastError), detail: peer.lastError }
        : { tone: "error", text: `No SSH connection to ${peer.sshHost}`, short: "No SSH connection", detail: "" };
  }
  if (peer.lastError)
    return { tone: "error", text: humanizeError(peer.lastError), detail: peer.lastError };
  return { tone: "pending", text: "Connecting…", detail: "" };
}

// "38 ms", "1.4 s": a ping's round trip.
export function rttText(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

function connectedStatus(peer: PeerClient): LongStatus {
  const link = peer.link;
  if (link?.health === "silent")
    return {
      tone: "pending",
      text: "Not responding",
      detail: "Still connected, but it hasn't answered for a few seconds. lpm reconnects after a minute of silence.",
      reconnect: true,
      ...(peer.canWake && { wake: "offer" as const }),
    };
  if (link?.health === "slow" && link.rttMs)
    return { tone: "pending", text: `Slow · ${rttText(link.rttMs)} round trip`, short: "Slow", detail: "" };
  const base = peer.overTailscale ? "Connected over Tailscale" : "Connected";
  const text = link?.rttMs ? `${base} · ${rttText(link.rttMs)}` : base;
  const failed = peer.updateError ? { updateFailed: peer.updateError } : {};
  if (!peer.foundAt) return { tone: "live", text, detail: "", ...failed };
  const found = `${text} · found at its new address, ${peer.foundAt}`;
  return { tone: "live", text: found, short: text, detail: "", ...failed };
}

// What brings a paired machine that isn't answering back: resuming it here,
// pairing again once it stopped accepting this one, checking a changed identity
// where the warning about it is, or a reconnect.
export type PeerFix = "turnOn" | "pairAgain" | "checkIdentity" | "reconnect";

const REVOKED = /unauthorized|auth failed|401/i;

export function peerFix(status: PeerStatus | null): PeerFix {
  if (status?.tone === "off") return "turnOn";
  if (status?.identity) return "checkIdentity";
  if (status?.tone === "error" && REVOKED.test(status.detail)) return "pairAgain";
  return "reconnect";
}

// Whether a retry is worth offering: once a dial has actually failed (while
// it's still "Connecting…" a retry would interrupt the attempt in flight), and
// only when a reconnect is what brings it back.
export function canReconnect(status: PeerStatus): boolean {
  return peerFix(status) === "reconnect" && (status.tone === "error" || !!status.reconnect);
}

// What to say about a paired machine that isn't answering, wherever its things
// are missing from, and the one thing that brings it back. Paused here, no
// longer accepting this one, or no longer the machine this one knew: no retry
// fixes those, so the copy says what will. While lpm updates there, nothing has
// to: `fix` is null.
export function peerDownCopy(
  alias: string,
  status: PeerStatus | null,
): { title: string; detail: string; fix: PeerFix | null } {
  if (status?.updating) {
    return { title: `Updating lpm on ${alias}…`, detail: "Its projects come back once lpm restarts there.", fix: null };
  }
  const fix = peerFix(status);
  if (fix === "turnOn") {
    return {
      title: `${alias} is paused on ${MACHINE.thisMachine}`,
      detail: "Resume it to bring its projects back.",
      fix,
    };
  }
  if (fix === "pairAgain") {
    return {
      title: `${alias} no longer accepts ${MACHINE.thisMachine}`,
      detail: "Its access was removed there. Pair again to bring its projects back.",
      fix,
    };
  }
  if (fix === "checkIdentity") {
    return status?.identity?.kind === "changed"
      ? {
          title: `${alias}'s identity changed`,
          detail: "Someone may be intercepting the connection. Its connection settings say what to check first.",
          fix,
        }
      : {
          title: `Check ${alias}'s identity`,
          detail: `${MACHINE.ThisMachine} has none saved for it. Its connection settings show the one it answers with.`,
          fix,
        };
  }
  return { title: `${alias} disconnected`, detail: downDetail(status), fix };
}

function downDetail(status: PeerStatus | null): string {
  if (status?.wake === "waking") return "Waking it. This can take up to a minute…";
  if (status?.wake === "failed") return status.detail;
  return status?.tone === "error" ? `${status.text.replace(/\.$/, "")}. Trying again…` : "Reconnecting…";
}
