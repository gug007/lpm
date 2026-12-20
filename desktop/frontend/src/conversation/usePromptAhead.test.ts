import { describe, expect, it } from "vitest";
import { newPrompt, writtenBefore } from "./usePromptAhead";
import type { ConversationItem } from "./types";

const prompt = (at?: number): ConversationItem => ({ id: "p", kind: "prompt", text: "go", at });

describe("writtenBefore", () => {
  it("takes a prompt sent before the question its turn asks as that turn's", () => {
    expect(writtenBefore(prompt(1_000), { state: "needs-you", since: 2_000 })).toBe(true);
  });

  it("leaves a prompt sent after a question that was still showing as ahead of it", () => {
    expect(writtenBefore(prompt(3_000), { state: "needs-you", since: 2_000 })).toBe(false);
  });

  it("measures a finished turn from its end", () => {
    expect(writtenBefore(prompt(1_500), { state: "done", since: 1_000, until: 2_000 })).toBe(true);
    expect(writtenBefore(prompt(2_500), { state: "done", since: 1_000, until: 2_000 })).toBe(false);
  });

  it("can't tell without both times", () => {
    expect(writtenBefore(prompt(), { state: "needs-you", since: 2_000 })).toBe(false);
    expect(writtenBefore(prompt(1_000), { state: "done", since: null })).toBe(false);
  });
});

describe("newPrompt", () => {
  const sent = (text: string): ConversationItem => ({ id: "p", kind: "prompt", text });

  it("takes a prompt sent since the conversation opened", () => {
    expect(newPrompt(sent("what does this do?"), "a")).toBe("p");
    expect(newPrompt(sent("/Users/me/notes.md has the plan"), "a")).toBe("p");
  });

  it("leaves a slash command, which Claude may run itself with no turn", () => {
    expect(newPrompt(sent("/effort low"), "a")).toBeUndefined();
    expect(newPrompt(sent("/model"), "a")).toBeUndefined();
  });

  it("leaves the prompt it opened on, and anything before it knows", () => {
    expect(newPrompt(sent("go"), "p")).toBeUndefined();
    expect(newPrompt(sent("go"), undefined)).toBeUndefined();
  });
});
