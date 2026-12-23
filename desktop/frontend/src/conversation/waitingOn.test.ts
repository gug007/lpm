import { describe, expect, it } from "vitest";
import type { ConversationItem } from "./types";
import { waitingOn } from "./waitingOn";

const prompt: ConversationItem = { id: "p", kind: "prompt", text: "Ship it" };
const text = (id: string, said: string): ConversationItem => ({ id, kind: "text", text: said });
const running = (step: Partial<Extract<ConversationItem, { kind: "tool" }>>): ConversationItem => ({
  id: "t",
  kind: "tool",
  what: "other",
  verb: "Using",
  state: "running",
  ...step,
});

describe("waitingOn", () => {
  it("is the question the agent put", () => {
    const items = [prompt, running({ verb: "Asking", subject: "Which region?" })];
    expect(waitingOn(items, "Claude Code")).toEqual({ question: "Which region?" });
  });

  it("is the command it wants to run, whole", () => {
    const items = [prompt, running({ what: "run", verb: "Running", subject: "Push the tag", command: "git push --tags" })];
    expect(waitingOn(items, "Codex")).toEqual({ question: "Codex wants to run a command", detail: "git push --tags" });
  });

  it("is the question its last reply ends on, in plain words", () => {
    const items = [prompt, text("a", "Tests pass. Should I push **main** now?")];
    expect(waitingOn(items, "Codex")).toEqual({ question: "Should I push main now?", closing: true });
  });

  it("is nothing once the user has answered, or when the chat doesn't say", () => {
    expect(waitingOn([prompt, text("a", "Should I push?"), { ...prompt, id: "p2" }], "Codex")).toBeNull();
    expect(waitingOn([prompt, text("a", "All done.")], "Codex")).toBeNull();
    expect(waitingOn([], "Codex")).toBeNull();
  });
});
