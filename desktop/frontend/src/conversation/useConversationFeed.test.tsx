// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationFrame } from "./types";
import { useConversationFeed, type ConversationFeed } from "./useConversationFeed";

const polls = vi.hoisted(() => ({
  answer: [] as ((frame: ConversationFrame | null) => void)[],
  poll: vi.fn((_watch: string) => new Promise<ConversationFrame | null>((resolve) => polls.answer.push(resolve))),
  close: vi.fn(async (_watch: string, _project: string) => {}),
}));

vi.mock("../../bridge/commands", () => ({
  AgentConversationPoll: polls.poll,
  AgentConversationClose: polls.close,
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
  it("requests a fresh snapshot when a still card loses its first reply", async () => {
    vi.useFakeTimers();
    try {
      polls.poll.mockRejectedValueOnce(new Error("Disconnected"));
      await act(async () => root.render(<Probe key="new" live={false} once />));
      const lost = polls.poll.mock.lastCall![0];
      expect(polls.close).toHaveBeenCalledWith(lost, "app");
      expect(feed.list.error).toContain("Disconnected");
      await act(async () => vi.advanceTimersByTime(2000));
      expect(polls.poll.mock.lastCall![0]).not.toBe(lost);
      await answer({ ok: true, reset: true, items: [{ id: "a", kind: "text", text: "Recovered" }] });
      expect(feed.list.loaded).toBe(true);
      expect(feed.list.error).toBeUndefined();
      expect(feed.list.items[0].id).toBe("a");
      await act(async () => vi.advanceTimersByTime(5000));
      expect(polls.answer).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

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
