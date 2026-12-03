import { describe, expect, it } from "vitest";
import { sentenceAt } from "./sentenceAt";

describe("sentenceAt", () => {
  const text = "The four reviews are running. I'll apply fixes once all of them report.\nThen I'll say so";

  it("finds the sentence around the word being heard", () => {
    expect(sentenceAt(text, 0)).toBe("The four reviews are running.");
    expect(sentenceAt(text, text.indexOf("them"))).toBe("I'll apply fixes once all of them report.");
  });

  it("ends a sentence at a line break and takes the unfinished last one whole", () => {
    expect(sentenceAt(text, text.indexOf("say"))).toBe("Then I'll say so");
  });

  it("keeps a dotted name inside its sentence", () => {
    expect(sentenceAt("Open config.ts now. Done.", 5)).toBe("Open config.ts now.");
  });
});
