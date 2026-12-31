import { MACHINE as M } from "../machineWords";

export type PairsBack = "notAsked" | "yes" | "tooOld" | "no";

// What to say when a computer that was to open this one too can't: the way it was
// connected works, so this is a note rather than a failure.
export function pairsBackNote(back: PairsBack | undefined, name = ""): { title: string; text: string } | null {
  if (back !== "tooOld" && back !== "no") return null;
  const who = name || M.otherMachine;
  const invite = `create an invite on ${M.thisMachine} and paste it there`;
  return {
    title: `Connected to ${who}, but it can't open ${M.thisMachine} yet`,
    text:
      back === "tooOld"
        ? `Its lpm is too old to do both at once. Update it, or ${invite}.`
        : `It couldn't reach ${M.thisMachine}. To let it in, ${invite}.`,
  };
}
