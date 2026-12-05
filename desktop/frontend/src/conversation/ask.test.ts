import { describe, expect, it } from "vitest";
import { askedStep, askTitle, diffCounts, optionText, waitingStep } from "./ask";
import type { ConversationItem, ToolItem } from "./types";

const tool = (id: string, extra: Partial<ToolItem> = {}): ToolItem => ({
  id, kind: "tool", what: "edit", verb: "Editing", state: "running", subject: "deploy.yml", ...extra,
});
const prompt = (id: string): ConversationItem => ({ id, kind: "prompt", text: id });

describe("waitingStep", () => {
  it("is the live turn's newest running call", () => {
    const items = [prompt("p"), tool("a"), tool("b", { state: "done" }), tool("c"), tool("d", { state: "done" })];
    expect(waitingStep(items)?.id).toBe("c");
    expect(waitingStep([tool("a"), prompt("p"), tool("b", { state: "done" })])).toBeUndefined();
  });
});

describe("askedStep", () => {
  it("is the waiting step, but none for the agent's own question, which the card already shows", () => {
    const asking = tool("q", { what: "other", verb: "Asking", subject: "Which date format?" });
    expect(askedStep([prompt("p"), tool("a")])?.id).toBe("a");
    expect(askedStep([prompt("p"), tool("a", { state: "done" }), asking])).toBeUndefined();
  });
});

describe("askTitle", () => {
  it("names what the step wants and its target", () => {
    expect(askTitle("Claude", tool("a"))).toBe("Claude wants to edit deploy.yml");
    expect(askTitle("Codex", tool("a", { what: "run", verb: "Running", subject: "npm test" }))).toBe(
      "Codex wants to run a command",
    );
    expect(askTitle("Claude", tool("a", { what: "other", verb: "Asking" }))).toBeNull();
    expect(askTitle("Claude", undefined)).toBeNull();
  });
});

describe("diffCounts", () => {
  it("counts a diff's added and removed lines", () => {
    const diff = { style: "diff" as const, text: "@@ -3,1 +3,2 @@\n-a\n+b\n+c" };
    expect(diffCounts([{ style: "code", label: "File", text: "a.ts" }, diff])).toEqual({ added: 2, removed: 1 });
    expect(diffCounts([])).toBeNull();
  });
});

describe("optionText", () => {
  const option = (label: string, typed = false) => ({ key: "1", label, description: "", selected: false, typed });

  it("lifts the agent's recommendation off the label", () => {
    expect(optionText(option("Yes, hide it elsewhere (Recommended)"))).toEqual({
      label: "Yes, hide it elsewhere",
      recommended: true,
    });
    expect(optionText(option("Show it everywhere"))).toEqual({ label: "Show it everywhere", recommended: false });
    expect(optionText(option("(Recommended)"))).toEqual({ label: "(Recommended)", recommended: false });
  });

  it("words the CLI's free-text option as a choice", () => {
    expect(optionText(option("Type something.", true)).label).toBe("Something else");
    expect(optionText(option("Chat about this", true)).label).toBe("Chat about this");
    expect(optionText(option("Type something.")).label).toBe("Type something.");
  });
});
