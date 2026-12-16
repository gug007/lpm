import { describe, expect, it } from "vitest";
import { askerLabel } from "./agentFilesWords";

describe("agentFilesWords", () => {
  it("names the asker by what lpm could tell", () => {
    expect(askerLabel({ agent: "Codex", project: "shop" })).toBe("Codex in shop");
    expect(askerLabel({ agent: "", project: "shop" })).toBe("a command in shop");
    expect(askerLabel({ agent: "", project: "" })).toBe("a program outside lpm's terminals");
    expect(askerLabel({ agent: "", project: "shop", kind: "run" })).toBe("a program in shop");
  });
});
