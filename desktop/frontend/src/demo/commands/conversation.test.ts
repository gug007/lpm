import { describe, expect, it } from "vitest";
import type { ConversationFrame } from "../../conversation/types";
import { recordAnswer, recordAsk, recordPrompt } from "../agents/transcript";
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
