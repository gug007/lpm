// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ChatPin } from "../../conversation/chatPins";
import { conversationRows } from "../../conversation/rows";
import type { ConversationItem } from "../../conversation/types";
import type { ConversationFeed } from "../../conversation/useConversationFeed";
import type { ConversationRowsPlace } from "./ConversationRows";
import { KeptFolds } from "./keptFolds";
import { useChatPins, type ChatPins } from "./useChatPins";

const calls = vi.hoisted(() => ({ pin: vi.fn(), unpin: vi.fn() }));
vi.mock("../../../bridge/commands", () => ({ AgentConversationPin: calls.pin, AgentConversationUnpin: calls.unpin }));

const prompt = (id: string): ConversationItem => ({ id, kind: "prompt", text: id });
const text = (id: string): ConversationItem => ({ id, kind: "text", text: id });
const step = (id: string): ConversationItem => ({ id, kind: "tool", what: "run", verb: "Ran", state: "done" });
const pin = (id: string): ChatPin => ({ id, label: id });
const session = { provider: "claude" as const, sessionId: "s" };

const toRow = vi.fn(() => true);
const toEntry = vi.fn(() => true);
const place = { current: { toRow, toEntry } as unknown as ConversationRowsPlace };
const leaveEnd = vi.fn();
let kept: KeptFolds;
let pins: ChatPins;
let root: Root;

function Probe({ items, earlier, at }: { items: ConversationItem[]; earlier?: ConversationItem[]; at?: ChatPin[] }) {
  const [list, setList] = useState({ items, more: !!earlier, loaded: true, pins: at });
  const feed = {
    list,
    loadBack: async (id: string) => {
      setList((now) => ({ ...now, items: [...earlier!, ...now.items], more: false }));
      return earlier!.some((item) => item.id === id) ? "there" : "gone";
    },
    setPins: (pins: ChatPin[]) => setList((now) => ({ ...now, pins })),
  } as unknown as ConversationFeed;
  pins = useChatPins(feed, conversationRows(list.items, false), place, kept, leaveEnd, "app", session);
  return null;
}

const show = (probe: React.ReactNode) => act(async () => root.render(probe));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  kept = new KeptFolds();
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(() => root.unmount()));

it("pins a message with its words, and unpins one that is", async () => {
  await show(<Probe items={[prompt("p"), text("a")]} at={[]} />);
  calls.pin.mockResolvedValue([pin("a")]);
  await act(async () => pins.toggle?.({ id: "a", at: 5, text: "Done." }));
  expect(calls.pin).toHaveBeenCalledWith("app", "claude", "s", "a", 5, "Done.");
  expect(pins.pinned.has("a")).toBe(true);
  calls.unpin.mockResolvedValue([]);
  await act(async () => pins.toggle?.({ id: "a", text: "Done." }));
  expect(calls.unpin).toHaveBeenCalledWith("app", "claude", "s", "a");
  expect(pins.placed).toEqual([]);
});

it("offers no pinning where the host keeps no pins", async () => {
  await show(<Probe items={[prompt("p")]} />);
  expect(pins.toggle).toBeUndefined();
});

it("loads back to a message that isn't there yet, then goes to it", async () => {
  await show(<Probe items={[prompt("p2"), text("a2")]} earlier={[prompt("p1"), text("a1")]} at={[pin("a1")]} />);
  await act(async () => pins.goTo("a1"));
  expect(toRow).toHaveBeenCalledWith("a1");
  expect(leaveEnd).toHaveBeenCalled();
  expect(pins.arrived).toEqual({ id: "a1", n: 1 });
  expect(pins.finding).toBeNull();
});

it("opens a finished turn's work to show a message folded into it", async () => {
  await show(<Probe items={[prompt("p"), text("m"), step("s"), text("a")]} at={[pin("m")]} />);
  await act(async () => {
    pins.goTo("m");
    await new Promise((done) => setTimeout(done, 40));
  });
  expect(kept.get("work:p")).toBe(true);
  expect(toRow).toHaveBeenCalledWith("work:p");
  expect(toEntry).toHaveBeenCalledWith("m");
});
