import { describe, expect, it } from "vitest";
import type { ConversationRow, StepEntry } from "./rows";
import { hugsWords, spaceAbove, stepLines, thoughtTime } from "./stepLines";
import type { ToolItem } from "./types";

const tool = (id: string, what: ToolItem["what"] = "run"): StepEntry => ({
  kind: "tool",
  id,
  item: { id, kind: "tool", what, verb: what === "think" ? "Thought for 24s" : "Ran", state: "done" },
});
const commands = (id: string): StepEntry => ({
  kind: "commands",
  id,
  calls: [(tool(`${id}a`) as { item: ToolItem }).item, (tool(`${id}b`) as { item: ToolItem }).item],
});
const shape = (steps: StepEntry[]) => stepLines(steps).map((line) => [line.entry.id, line.thought?.id]);

describe("stepLines", () => {
  it("puts a thought on the line of the step it led to", () => {
    expect(shape([tool("t", "think"), commands("c")])).toEqual([["c", "t"]]);
  });

  it("puts a thought that ends the run on the step before it", () => {
    expect(shape([tool("r"), tool("t", "think")])).toEqual([["r", "t"]]);
  });

  it("keeps a thought with words on its own line, for its first sentence", () => {
    const worded = tool("t", "think") as { item: ToolItem } & StepEntry;
    worded.item.thinking = "Check the queue first.";
    expect(shape([worded, commands("c")])).toEqual([
      ["t", undefined],
      ["c", undefined],
    ]);
  });

  it("keeps a thought alone on its line when there's no step to join", () => {
    expect(shape([tool("t", "think")])).toEqual([["t", undefined]]);
  });

  it("gives a step one thought at most", () => {
    expect(shape([tool("a", "think"), tool("r"), tool("b", "think")])).toEqual([
      ["r", "a"],
      ["b", undefined],
    ]);
    expect(shape([tool("a", "think"), tool("b", "think"), tool("r")])).toEqual([
      ["a", undefined],
      ["r", "b"],
    ]);
  });

  it("leaves steps without thoughts as they are", () => {
    expect(shape([tool("r"), commands("c")])).toEqual([
      ["r", undefined],
      ["c", undefined],
    ]);
  });
});

describe("thoughtTime", () => {
  it("reads the time off a thought's verb", () => {
    expect(thoughtTime("Thought for 24s")).toBe("24s");
    expect(thoughtTime("Thought for 2m 6s")).toBe("2m 6s");
    expect(thoughtTime("Thought")).toBeUndefined();
  });
});

describe("spaceAbove", () => {
  const words: ConversationRow = {
    kind: "item",
    id: "w",
    item: { id: "w", kind: "text", text: "Checking the build." },
  };
  const steps: ConversationRow = { kind: "steps", id: "s", steps: [tool("r")] };

  it("keeps steps right under the words that called them, in the compact chat only", () => {
    expect(hugsWords(words, steps)).toBe(true);
    expect(spaceAbove(words, steps, true)).toBe("pt-0.5");
    expect(spaceAbove(words, steps, false)).toBe("pt-2.5");
  });

  it("keeps a prompt with its own work, well clear of the turn before", () => {
    const prompt: ConversationRow = { kind: "item", id: "p", item: { id: "p", kind: "prompt", text: "Ship it" } };
    const day: ConversationRow = { kind: "day", id: "d", label: "Today" };
    expect(spaceAbove(words, prompt, false)).toBe("pt-8");
    expect(spaceAbove(words, prompt, true)).toBe("pt-8");
    expect(spaceAbove(prompt, words, true)).toBe("pt-3");
    expect(spaceAbove(prompt, steps, false)).toBe("pt-3");
    expect(spaceAbove(day, prompt, false)).toBe("pt-2.5");
    expect(spaceAbove(undefined, prompt, false)).toBe("");
  });

  it("spaces everything else as before", () => {
    expect(hugsWords(steps, words)).toBe(false);
    expect(spaceAbove(steps, words, true)).toBe("pt-2.5");
    expect(spaceAbove(undefined, steps, true)).toBe("");
  });
});
