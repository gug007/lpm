import { describe, expect, it } from "vitest";
import { findPart, partNote, promptPart, withPart, wordCount } from "./composerPart";

const value = "Fix the table. maybe look at it too. See [Image #1].";
const at = value.indexOf("maybe");
const part = promptPart(value, at - 1, at + "maybe look at it too".length + 1)!;

describe("promptPart", () => {
  it("leaves the blanks around the words where they are", () => {
    expect(promptPart(value, at - 1, at + 6)).toEqual({ before: "Fix the table. ", text: "maybe", after: value.slice(at + 5) });
  });

  it("needs words, not only an image or blanks", () => {
    expect(promptPart(value, 14, 15)).toBeNull();
    expect(promptPart(value, value.indexOf("[Image"), value.length - 1)).toBeNull();
  });

  it("counts words, an image not among them", () => {
    expect(wordCount("maybe also look if the example works or not")).toBe(9);
    expect(wordCount("see [Image #12] here")).toBe(2);
  });
});

it("puts the answer back between what was around it, images included", () => {
  expect(withPart(part, "Check it.")).toBe("Fix the table. Check it. See [Image #1].");
});

it("finds the words again after the rest changed, and says when they are gone", () => {
  expect(findPart(`Please. ${value}`, part)?.before).toBe("Please. Fix the table. ");
  expect(findPart("Something else", part)).toBeNull();
});

it("shows the AI where the part sits", () => {
  expect(partNote(part)).toContain(`Fix the table. <part>${part.text}</part>`);
});
