import { canReconnect, peerFix, type PeerStatus } from "./peerStatus";

// The one button beside a computer's state that is most likely to bring it
// back. Waking it reconnects too, so a computer lpm can wake needs no second
// button; the rest of what can be done stays in its menu.
export type PeerNextStep = "resume" | "pairAgain" | "settings" | "wake" | "reconnect";

export const NEXT_STEP_LABEL: Record<PeerNextStep, string> = {
  resume: "Resume",
  pairAgain: "Pair again",
  settings: "Connection settings",
  wake: "Wake",
  reconnect: "Reconnect",
};

export function peerNextStep(status: PeerStatus): PeerNextStep | null {
  const fix = peerFix(status);
  if (fix === "turnOn") return "resume";
  if (fix === "pairAgain") return "pairAgain";
  if (fix === "checkIdentity") return "settings";
  if (!canReconnect(status)) return null;
  return status.wake && status.wake !== "waking" ? "wake" : "reconnect";
}

// Everything known about a state, for its tooltip and screen readers: the whole
// sentence, and what is behind it where the sentence is already the short one.
export function fullReason(status: PeerStatus): string {
  const more = status.text === status.short && status.detail !== status.text ? status.detail : "";
  return more ? `${status.text}. ${more}` : status.text;
}
