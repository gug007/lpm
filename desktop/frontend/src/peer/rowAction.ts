import { canReconnect, peerFix, type PeerStatus } from "./peerStatus";

export type RowAction = "resume" | "pairAgain" | "checkIdentity" | "reconnect" | "update";

// The one thing worth a button on a machine's row. `canResume` is false on a row
// that has its own on/off switch. A server whose identity changed still gets
// Reconnect, for once its old one was removed; one with none saved is asked for
// it first, as SSH won't connect before that.
export function rowAction(
  status: PeerStatus,
  { canResume, behind }: { canResume: boolean; behind: boolean },
): RowAction | null {
  const fix = peerFix(status);
  if (fix === "turnOn" && canResume) return "resume";
  if (fix === "pairAgain") return "pairAgain";
  if (fix === "checkIdentity") return status.identity?.kind === "unknown" ? "checkIdentity" : "reconnect";
  if (canReconnect(status)) return "reconnect";
  return behind ? "update" : null;
}
