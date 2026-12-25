import { describe, expect, it } from "vitest";
import { answerPreview } from "./answerPreview";

describe("answerPreview", () => {
  it("skips headings and joins the lines that follow", () => {
    expect(answerPreview("## Summary\n\nFixed the login redirect.\nTests pass.")).toBe("Fixed the login redirect. Tests pass.");
    expect(answerPreview("**Summary**\n\nRenamed the file.")).toBe("Renamed the file.");
  });

  it("drops the marks for bold, lists, code and links", () => {
    expect(answerPreview("- **One**: use `npm ci`\n- [Two](https://x.dev) is *done*\n1. third")).toBe(
      "One: use npm ci Two is done third",
    );
  });

  it("leaves code fences and table rules out, and names with underscores alone", () => {
    expect(answerPreview("```ts\nconst my_long_name = 1;\n```")).toBe("const my_long_name = 1;");
    expect(answerPreview("| a | b |\n|---|---|\n| 1 | 2 |")).toBe("a b 1 2");
  });

  it("falls back to the heading when there is nothing else", () => {
    expect(answerPreview("# Done")).toBe("Done");
    expect(answerPreview("Done.")).toBe("Done.");
  });

  it("stops once two rows are full", () => {
    expect(answerPreview(Array(100).fill("a line of words").join("\n")).length).toBeLessThan(260);
  });
});
