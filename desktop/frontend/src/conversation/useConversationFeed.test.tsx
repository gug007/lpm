// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationFrame } from "./types";
import { useConversationFeed, type ConversationFeed } from "./useConversationFeed";

const polls = vi.hoisted(() => ({ answer: [] as ((frame: ConversationFrame | null) => void)[] }));

vi.mock("../../bridge/commands", () => ({
  AgentConversationPoll: () => new Promise((resolve) => polls.answer.push(resolve)),
  AgentConversationClose: async () => {},
  AgentConversationPage: async () => ({ ok: true, items: [], more: false }),
}));

const session = { provider: "claude" as const, sessionId: "s" };
let feed: ConversationFeed;
let root: Root;

function Probe({ live, once }: { live: boolean; once?: boolean }) {
  feed = useConversationFeed("app", session, { active: true, live, once });
  return null;
}

async function answer(frame: ConversationFrame | null) {
  await act(async () => {
    polls.answer.shift()?.(frame);
    await Promise.resolve();
  });
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  polls.answer = [];
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe live />));
  await answer({ ok: true, reset: true, items: [{ id: "p", kind: "prompt", text: "Fix it" }] });
});

afterEach(() => act(() => root.unmount()));

describe("useConversationFeed", () => {
  it("says the agent stopped only with the read that came after", async () => {
    expect(feed.live).toBe(true);
    await act(async () => root.render(<Probe live={false} />));
    expect(feed.live).toBe(true);
    await answer({ ok: true, reset: false, items: [{ id: "a", kind: "text", text: "Done." }] });
    expect(feed.live).toBe(false);
    expect(feed.list.items.map((item) => item.id)).toEqual(["p", "a"]);
  });

  it("reads again at once when the agent stops while a read is out", async () => {
    act(() => root.unmount());
    polls.answer = [];
    vi.useFakeTimers();
    try {
      root = createRoot(document.createElement("div"));
      await act(async () => root.render(<Probe live />));
      expect(polls.answer).toHaveLength(1);
      await act(async () => root.render(<Probe live={false} />));
      await answer({ ok: true, reset: true, items: [{ id: "p", kind: "prompt", text: "Fix it" }] });
      expect(feed.live).toBe(true);
      await act(async () => vi.advanceTimersByTime(0));
      expect(polls.answer).toHaveLength(1);
      await answer(null);
      expect(feed.live).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads a still chat once, and again once it stirs", async () => {
    act(() => root.unmount());
    polls.answer = [];
    vi.useFakeTimers();
    try {
      root = createRoot(document.createElement("div"));
      await act(async () => root.render(<Probe live={false} once />));
      await answer({ ok: true, reset: true, items: [{ id: "p", kind: "prompt", text: "Fix it" }] });
      await act(async () => vi.advanceTimersByTime(10_000));
      expect(polls.answer).toHaveLength(0);
      await act(async () => root.render(<Probe live={false} once={false} />));
      expect(polls.answer).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
