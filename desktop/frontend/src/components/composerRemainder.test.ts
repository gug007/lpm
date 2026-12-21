import { describe, expect, it } from "vitest";
import { unsentRemainder } from "./composerRemainder";

describe("unsentRemainder", () => {
  it("keeps nothing of a prompt that went out as it stands", () => {
    expect(unsentRemainder("fix the layout", "fix the layout")).toBe("");
    expect(unsentRemainder("fix the layout ", "fix the layout\u00a0")).toBe("");
    expect(unsentRemainder("fix the layout [Image #1] ", "fix the layout [Image #1]")).toBe("");
    expect(unsentRemainder("fix the layout", "")).toBe("");
  });

  it("keeps what was typed after it while it was on its way", () => {
    expect(unsentRemainder("fix this [Image #1] ", "fix this [Image #1] Then the header")).toBe("Then the header");
    expect(unsentRemainder("fix this [Image #1]\u00a0", "fix this [Image #1] Then [Image #2]")).toBe("Then [Image #2]");
    expect(unsentRemainder("fix this", "fix this\nand that\n  too")).toBe("and that\n  too");
  });

  it("keeps the whole prompt when it was changed elsewhere", () => {
    expect(unsentRemainder("fix the layout", "fix the old layout")).toBe("fix the old layout");
    expect(unsentRemainder("fix the layout", "something else")).toBe("something else");
  });
});
