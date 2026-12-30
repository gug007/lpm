// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KeptEntries } from "./keptEntries";
import type { ConversationFrame, ConversationItem, ConversationPage } from "./types";
import { useConversationFeed, type ConversationFeed } from "./useConversationFeed";

const polls = vi.hoisted(() => ({
  answer: [] as ((frame: ConversationFrame | null) => void)[],
  poll: vi.fn(
    (_watch: string, ..._of: [string, string, string, string?, string?, KeptEntries?]) =>
      new Promise<ConversationFrame | null>((resolve) => polls.answer.push(resolve)),
  ),
  page: vi.fn(async (): Promise<ConversationPage> => ({ ok: true, items: [], more: false })),
  close: vi.fn(async (_watch: string, _project: string) => {}),
}));

vi.mock("../../bridge/commands", () => ({
  AgentConversationPoll: polls.poll,
  AgentConversationClose: polls.close,
  AgentConversationPage: polls.page,
}));

const session = { provider: "claude" as const, sessionId: "s" };
const text = (id: string, v?: string): ConversationItem => ({ id, kind: "text", text: id, ...(v && { v }) });
const lastKept = () => polls.poll.mock.lastCall![6];
let feed: ConversationFeed;
let root: Root;

function Probe({ live, once, active = true }: { live: boolean; once?: boolean; active?: boolean }) {
  feed = useConversationFeed("app", session, { active, live, once });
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

  it("has caught up once it's read again after being out of sight", async () => {
    expect(feed.caughtUp).toBe(true);
    await act(async () => root.render(<Probe live active={false} />));
    expect(feed.caughtUp).toBe(false);
    await act(async () => root.render(<Probe live={false} />));
    expect(feed.caughtUp).toBe(false);
    await answer({ ok: true, reset: false, items: [text("a")] });
    expect(feed.caughtUp).toBe(true);
    expect(feed.list.items.map((item) => item.id)).toEqual(["p", "a"]);
  });

  it("has not caught up by a read from before the window was covered", async () => {
    let hidden = false;
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
    const cover = (to: boolean) =>
      act(async () => {
        hidden = to;
        document.dispatchEvent(new Event("visibilitychange"));
      });
    vi.useFakeTimers();
    try {
      await act(async () => root.render(<Probe live={false} />));
      expect(polls.answer).toHaveLength(1);
      await cover(true);
      expect(feed.caughtUp).toBe(false);
      await answer(null);
      expect(feed.caughtUp).toBe(false);
      await act(async () => vi.advanceTimersByTime(5000));
      expect(polls.answer).toHaveLength(0);
      await cover(false);
      expect(polls.answer).toHaveLength(1);
      expect(feed.caughtUp).toBe(false);
      await answer({ ok: true, reset: false, items: [text("a")] });
      expect(feed.caughtUp).toBe(true);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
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

  it("says what it scrolled back to with the next read, once", async () => {
    vi.useFakeTimers();
    try {
      act(() => root.unmount());
      polls.answer = [];
      root = createRoot(document.createElement("div"));
      await act(async () => root.render(<Probe live />));
      await answer({ ok: true, reset: true, items: [text("c", "vc")], more: true });
      polls.page.mockResolvedValueOnce({ ok: true, items: [text("a", "va"), text("b", "vb")], more: false });
      await act(async () => feed.loadEarlier());
      await act(async () => vi.advanceTimersByTime(500));
      expect(lastKept()).toEqual({ from: "a", before: "c", marks: ["va", "vb"] });
      await answer({ ok: true, reset: false, items: [{ ...text("a", "va2"), text: "changed" } as ConversationItem] });
      expect(feed.list.items.map((item) => "text" in item && item.text)).toEqual(["changed", "b", "c"]);
      await act(async () => vi.advanceTimersByTime(500));
      expect(lastKept()).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks at once about what it kept from before a list sent again", async () => {
    act(() => root.unmount());
    polls.answer = [];
    vi.useFakeTimers();
    try {
      root = createRoot(document.createElement("div"));
      await act(async () => root.render(<Probe live={false} once />));
      await answer({ ok: true, reset: true, items: [text("a", "va"), text("b", "vb")] });
      await act(async () => root.render(<Probe live once={false} />));
      // The host let the watch go meanwhile, and starts it over with the newest.
      await answer({ ok: true, reset: true, items: [text("b", "vb"), text("c", "vc")] });
      expect(feed.list.items.map((item) => item.id)).toEqual(["a", "b", "c"]);
      expect(polls.answer).toHaveLength(1);
      expect(lastKept()).toEqual({ from: "a", before: "b", marks: ["va"] });
      await answer(null);
      expect(polls.answer).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
