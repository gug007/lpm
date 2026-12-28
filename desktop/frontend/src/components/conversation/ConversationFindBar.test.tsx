// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentConversationSearch } from "../../../bridge/commands";
import type { ChatHit } from "../../conversation/chatSearch";
import { EMPTY_LIST } from "../../conversation/list";
import { ConversationFindBar } from "./ConversationFindBar";
import type { ConversationActions } from "./conversationScope";
import type { ConversationFind } from "./useConversationFind";

vi.mock("../../../bridge/commands", () => ({ AgentConversationSearch: vi.fn() }));
vi.mock("../../terminals", () => ({ getProjectTerminals: () => ({ hiddenSessions: ["claude:hidden"] }) }));

let container: HTMLDivElement;
let root: Root;
const close = vi.fn();
const NOW = 1_800_000_000_000;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ now: NOW });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  close.mockReset();
  vi.mocked(AgentConversationSearch).mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const hit = (sessionId: string, title: string, saidBy: ChatHit["saidBy"], after: string): ChatHit => ({
  provider: "claude",
  sessionId,
  title,
  updatedAt: NOW - 3_600_000,
  saidBy,
  before: "please ",
  found: "retry",
  after,
  item: `${sessionId}:${saidBy}`,
});

const feed = { list: { ...EMPTY_LIST, loaded: true }, lookBack: async () => null };

function Harness({ chats }: { chats: ConversationActions["chats"] }) {
  const [query, setQuery] = useState("");
  const find: ConversationFind = {
    open: true,
    query,
    searching: query.trim() !== "",
    count: 0,
    current: -1,
    matches: { current: [] },
    marked: { current: 0 },
    show: () => {},
    close,
    search: setQuery,
    step: () => {},
    aim: () => {},
    again: () => {},
  };
  return (
    <ConversationFindBar
      find={find}
      focusKey={0}
      feed={feed}
      goFar={() => {}}
      projectName="app"
      sessionId="open"
      chats={chats}
      zoom={1}
    />
  );
}

const field = () => container.querySelector("input") as HTMLInputElement;

function type(value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(field(), value);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const press = (key: string) =>
  act(() => {
    field().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });

const radio = (name: string) =>
  [...container.querySelectorAll('[role="radio"]')].find((el) => el.textContent?.startsWith(name)) as HTMLElement;

describe("ConversationFindBar", () => {
  it("finds in the project's other chats and opens the one picked at the words", async () => {
    vi.mocked(AgentConversationSearch).mockResolvedValue({
      hits: [
        hit("a", "Fix the queue", "prompt", " the job"),
        hit("hidden", "Hidden from Resume session", "reply", " here"),
        hit("a", "Fix the queue", "reply", " works"),
        hit("b", "Flaky CI", "reply", " twice"),
      ],
      searched: 12,
      more: false,
    });
    const open = vi.fn();
    act(() => root.render(<Harness chats={{ label: "app", open }} />));
    expect(field().placeholder).toBe("Find in the chat");

    act(() => radio("All app chats").click());
    expect(radio("All app chats").getAttribute("aria-checked")).toBe("true");
    expect(field().placeholder).toBe("Find in app chats");
    expect(container.textContent).toContain("Find what was asked and answered in every app chat.");

    type("retry");
    expect(AgentConversationSearch).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(AgentConversationSearch).toHaveBeenCalledWith("app", "retry", "open");
    expect([...container.querySelectorAll('[role="group"]')].map((g) => g.getAttribute("aria-label"))).toEqual(["Fix the queue", "Flaky CI"]);
    const options = [...container.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(options.map((o) => o.querySelector("p, span")?.textContent)).toEqual([
      "Fix the queue",
      "You: please retry the job",
      "Claude: please retry works",
      "Flaky CI",
      "Claude: please retry twice",
    ]);
    expect(options[1].querySelector("mark")?.textContent).toBe("retry");
    const selected = () => options.filter((o) => o.getAttribute("aria-selected") === "true").map((o) => options.indexOf(o));
    expect(selected()).toEqual([0]);

    const chat = (sessionId: string) => expect.objectContaining({ provider: "claude", sessionId });
    press("ArrowDown");
    press("ArrowDown");
    expect(selected()).toEqual([2]);
    expect(field().getAttribute("aria-activedescendant")).toBe(options[2].id);
    press("Enter");
    expect(close).toHaveBeenCalled();
    expect(open).toHaveBeenLastCalledWith(chat("a"), "retry", "a:reply");
    press("ArrowDown");
    press("Enter");
    expect(open).toHaveBeenLastCalledWith(chat("b"), "retry", undefined);
    press("ArrowDown");
    press("ArrowDown");
    expect(selected()).toEqual([0]);
    act(() => options[1].dispatchEvent(new MouseEvent("mousemove", { bubbles: true })));
    expect(selected()).toEqual([1]);
    act(() => options[1].click());
    expect(open).toHaveBeenLastCalledWith(chat("a"), "retry", "a:prompt");
  });

  it("says when no other chat has the words, or the search failed", async () => {
    vi.mocked(AgentConversationSearch).mockResolvedValueOnce({ hits: [], searched: 200, more: true });
    act(() => root.render(<Harness chats={{ label: "app", open: vi.fn() }} />));
    act(() => radio("All app chats").click());
    type("nowhere");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(container.textContent).toContain("No other app chat says “nowhere”.");
    expect(container.textContent).toContain("Searched the latest 200 chats.");

    vi.mocked(AgentConversationSearch).mockRejectedValueOnce("unknown command");
    type("nowhere at all");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(container.textContent).toContain("Couldn't search the other chats.");
  });

  it("only finds in this chat where the project's other chats can't be read", () => {
    act(() => root.render(<Harness chats={undefined} />));
    expect(container.querySelector('[role="radiogroup"]')).toBeNull();
    type("retry");
    press("Enter");
    expect(AgentConversationSearch).not.toHaveBeenCalled();
  });
});
