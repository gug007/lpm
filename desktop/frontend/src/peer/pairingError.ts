import { MACHINE as M } from "../machineWords";
import { type DialFailure, dialFailure } from "./dialFailure";

const UNREACHABLE = "could not reach that machine:";

const UNREACHABLE_TEXT: Record<DialFailure, string> = {
  refused: `Couldn't reach that ${M.noun}: lpm isn't open there, or Allow control is off.`,
  silent: `That ${M.noun} didn't answer. It may be asleep or on another network.`,
  offNetwork: `That ${M.noun} can't be reached from this network.`,
  unresolved: "That address doesn't resolve.",
};

// What someone pairing reads when it didn't work. A failure arrives as what the
// socket or the other machine said; the ones we recognize become what to do about
// it, and anything else stays as it came, as humanizeError does for the rows.
export function pairingError(raw: string, name?: string): string {
  const text = raw.trim();
  const s = text.toLowerCase();
  const who = name || `That ${M.noun}`;
  if (s === "own invite")
    return `That's ${M.thisMachine}'s own invite. Paste it on ${M.otherMachine} instead.`;
  if (s === "pairing declined") return `${who} declined the request.`;
  if (s === "pairing request timed out")
    return `${who} didn't answer in time. Try again, and accept it there.`;
  if (s.startsWith(UNREACHABLE)) {
    const why = text.slice(UNREACHABLE.length).trim();
    const dial = dialFailure(why);
    return dial
      ? UNREACHABLE_TEXT[dial]
      : `Couldn't reach that ${M.noun}: ${why}`;
  }
  return text;
}
