import { describe, expect, it } from "vitest";
import { MACHINE as M } from "../machineWords";
import { pairsBackNote } from "./pairsBackNote";

describe("pairsBackNote", () => {
  it("says nothing when it worked or wasn't asked for", () => {
    expect(pairsBackNote("yes", "Air")).toBeNull();
    expect(pairsBackNote("notAsked", "Air")).toBeNull();
    expect(pairsBackNote(undefined)).toBeNull();
  });

  it("says the first way works, and what the second needs", () => {
    expect(pairsBackNote("tooOld", "Air")).toEqual({
      title: `Connected to Air, but it can't open ${M.thisMachine} yet`,
      text: `Its lpm is too old to do both at once. Update it, or create an invite on ${M.thisMachine} and paste it there.`,
    });
    expect(pairsBackNote("no")!.title).toContain(M.otherMachine);
    expect(pairsBackNote("no", "Air")!.text).toContain(`couldn't reach ${M.thisMachine}`);
  });
});
