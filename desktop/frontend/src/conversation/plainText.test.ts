import { describe, expect, it } from "vitest";
import { entryLabel, plainText } from "./plainText";

describe("plainText", () => {
  it("reads markdown as its words", () => {
    expect(plainText("## Found\n- **SignupForm** has no `required`\n- see [docs](https://x.y)")).toBe(
      "Found SignupForm has no required see docs",
    );
    expect(plainText("snake_case_name stays")).toBe("snake_case_name stays");
  });
});

describe("entryLabel", () => {
  it("says an entry in a few words", () => {
    expect(entryLabel({ id: "a", kind: "tool", what: "edit", verb: "Edited", subject: "a.ts", state: "done" })).toBe(
      "Edited a.ts",
    );
    expect(entryLabel({ id: "b", kind: "text", text: "**Done.** All 64 tests pass, and the form now checks emails." })).toBe(
      "Done. All 64 tests pass, and the form no…",
    );
  });
});
