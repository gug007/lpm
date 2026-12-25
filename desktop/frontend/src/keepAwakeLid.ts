import { isMac } from "./platform";

// What closing a machine's lid does while Keep awake is on (keepawake_lid.rs):
// "none" without one, "stays" with a display and power connected, "unknown"
// where the system can't say.
export type Lid = "none" | "sleeps" | "stays" | "unknown";

export function readLid(raw: unknown): Lid {
  const lid = ((raw ?? {}) as Record<string, unknown>).lid;
  return lid === "none" || lid === "sleeps" || lid === "stays" ? lid : "unknown";
}

/** What can be said of a lid that is `unknown`. */
export const LID_UNKNOWN = isMac
  ? "Closing the lid still puts it to sleep, unless a display is connected."
  : "Closing a laptop's lid follows its power settings.";
