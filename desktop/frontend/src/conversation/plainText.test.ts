import { describe, expect, it } from "vitest";
import { entryLabel, firstSentence, plainText } from "./plainText";

describe("plainText", () => {
  it("reads markdown as its words", () => {
    expect(plainText("## Found\n- **SignupForm** has no `required`\n- see [docs](https://x.y)")).toBe(
      "Found SignupForm has no required see docs",
    );
    expect(plainText("snake_case_name stays")).toBe("snake_case_name stays");
  });
});

describe("firstSentence", () => {
  it("is the first thing a report says, past its headings and what leads up to it", () => {
    expect(firstSentence("# Results\n\n**Three of 318** links are broken, all in `deploy`. The rest work.")).toBe(
      "Three of 318 links are broken, all in deploy",
    );
    expect(firstSentence("Here is what I found:\n\n- Seven screenshots show the old sidebar\n- Two are missing")).toBe(
      "Seven screenshots show the old sidebar",
    );
    expect(firstSentence("I checked all the\npages. Fine.")).toBe("I checked all the pages");
    expect(firstSentence("Uses v1.2 of the client, e.g. in deploy.ts. Update it.")).toBe("Uses v1.2 of the client, e.g. in deploy.ts");
    expect(firstSentence("Does it work? Yes.")).toBe("Does it work?");
    expect(firstSentence("| Page | Links |\n| --- | --- |\n\nAll done…")).toBe("All done…");
  });

  it("is nothing for a report of code alone, and the lead where nothing follows", () => {
    expect(firstSentence("```\nnpm test\n```")).toBe("");
    expect(firstSentence("Files to change:")).toBe("Files to change:");
    expect(firstSentence("")).toBe("");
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
