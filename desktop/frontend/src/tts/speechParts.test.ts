import { describe, expect, it } from "vitest";
import { markdownParts, nextPart, plainParts, type SpokenText } from "./speechParts";

const parts = ({ text, parts }: SpokenText) => parts.map((at, i) => text.slice(at, parts[i + 1]).trim());

describe("markdownParts", () => {
  it("starts a part at each paragraph and heading, and takes a list as one", () => {
    const spoken = markdownParts("## Done\n\nThe build passes.\nAll of it.\n\n- One\n- Two\n\n  More on two.\n\nShip it?");
    expect(parts(spoken)).toEqual(["Done", "The build passes. All of it.", "One\nTwo\nMore on two.", "Ship it?"]);
  });

  it("leaves out code blocks", () => {
    expect(parts(markdownParts("Run this:\n\n```sh\nnpm test\n```\n\nThen push."))).toEqual(["Run this:", "Then push."]);
  });

  it("has nothing to say for an empty answer", () => {
    expect(markdownParts("\n\n")).toEqual({ text: "", parts: [] });
  });
});

it("sets a selection's parts apart by its empty lines", () => {
  expect(parts(plainParts("One line\nand its end.\n\nAnother."))).toHaveLength(2);
});

describe("nextPart", () => {
  it("is the first part after the word being heard, and none in the last", () => {
    expect(nextPart([0, 10, 30], null)).toBe(10);
    expect(nextPart([0, 10, 30], 10)).toBe(30);
    expect(nextPart([0, 10, 30], 34)).toBeNull();
  });
});
