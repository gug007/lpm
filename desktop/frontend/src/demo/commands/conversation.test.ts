import { describe, expect, it, vi } from "vitest";
import type { ConversationFrame } from "../../conversation/types";
import { demoConversation, recordAnswer, recordAsk, recordPrompt, recordStep } from "../agents/transcript";
import { filmDemoRequest } from "./agentVideos";
import { conversationCommands } from "./conversation";

const poll = () =>
  conversationCommands.agent_conversation_poll({ sessionId: "ask-session", watch: "w" }) as ConversationFrame | null;

describe("a demo conversation's poll", () => {
  it("sends a question again once it's answered", () => {
    recordPrompt("ask-session", "Fix the TODOs");
    const entry = recordAsk("ask-session", "How should I handle them?");
    expect(poll()?.items?.map((item) => item.kind === "tool" && item.verb)).toEqual([false, "Asking"]);
    expect(poll()).toBeNull();
    recordAnswer("ask-session", entry, "Patch them");
    expect(poll()).toEqual({
      ok: true,
      reset: false,
      more: false,
      items: [expect.objectContaining({ id: entry, verb: "Asked", state: "done", note: "Patch them" })],
      usage: expect.objectContaining({ window: 200_000 }),
    });
    expect(poll()).toBeNull();
  });
});

describe("a demo fork from one message", () => {
  it("holds the conversation up to the end of that message's turn", () => {
    for (const word of ["one", "two", "three"]) {
      recordPrompt("fork-source", word);
      recordStep("fork-source", { kind: "text", text: `answer ${word}` });
    }
    const [, , second] = demoConversation("fork-source");
    expect(conversationCommands.copy_claude_session_for_fork({ sessionId: "fork-source", at: second.id })).toBe(true);
    expect(demoConversation("forked")).toEqual([]);
    expect(conversationCommands.copy_claude_session_for_fork({ sessionId: "fork-source", at: second.id, forkId: "forked" })).toBe(true);
    expect(demoConversation("forked").map((item) => (item.kind === "prompt" || item.kind === "text" ? item.text : ""))).toEqual([
      "one",
      "answer one",
      "two",
      "answer two",
    ]);
    expect(demoConversation("fork-source")).toHaveLength(6);
    expect(conversationCommands.copy_claude_session_for_fork({ sessionId: "fork-source" })).toBe(false);
  });
});

describe("a demo prompt that asks for a video", () => {
  it("has the chat follow it until it plays", () => {
    vi.useFakeTimers();
    const videos = () => {
      const frame = conversationCommands.agent_conversation_poll({ sessionId: "film", watch: "f" }) as ConversationFrame | null;
      return frame?.agentVideos;
    };
    recordPrompt("film", "/explaincast Show checkout --quality low");
    expect(videos()).toBeUndefined();
    filmDemoRequest("shop", "film", "Fix the TODOs");
    filmDemoRequest("shop", "film", "/explaincast Show checkout --quality low");
    expect(videos()).toEqual([expect.objectContaining({ title: "Show checkout", stage: "making", step: 0 })]);
    vi.advanceTimersByTime(7000);
    expect(videos()).toEqual([expect.objectContaining({ step: 2, still: expect.any(String) })]);
    vi.advanceTimersByTime(5000);
    expect(videos()).toEqual([expect.objectContaining({ stage: "ready", media: expect.any(Object) })]);
    expect(videos()).toBeUndefined();
    vi.useRealTimers();
  });
});
