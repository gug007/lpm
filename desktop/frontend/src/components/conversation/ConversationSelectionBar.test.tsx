// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConversationSelectionBar } from "./ConversationSelectionBar";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const writeClipboard = vi.hoisted(() => vi.fn(async () => true));
vi.mock("../../copyToClipboard", () => ({ writeClipboard }));
const tts = vi.hoisted(() => ({ read: vi.fn(), enabled: true }));
vi.mock("../../store/tts", () => ({ useTTSStore: { getState: () => ({ read: tts.read }) } }));
vi.mock("../../store/settings", () => ({
  useSettingsStore: (select: (s: { ttsEnabled: boolean }) => unknown) => select({ ttsEnabled: tts.enabled }),
}));
const keepWordsAsTodo = vi.hoisted(() => vi.fn(async () => true));
vi.mock("../../todoKeep", () => ({ keepWordsAsTodo, todoListName: (name: string) => `${name}'s to-dos` }));

let host: HTMLDivElement;
let root: Root;
const quote = vi.fn();
const askAside = vi.fn();

function show(scope: Partial<ConversationScope> = {}, active = true) {
  const scroller = createRef<HTMLDivElement>();
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={{ quote, askAside, ...scope } as ConversationScope}>
        <div ref={scroller}>
          <div data-entry="p1">
            <p>please fix the queue</p>
          </div>
          <div data-entry="a1">
            <div data-answer>
              <p id="first">The queue retries twice.</p>
              <p id="second">It logs each one.</p>
            </div>
            <span id="footer">10:39 AM</span>
          </div>
          <div data-entry="a2">
            <div data-answer>
              <p id="other">All done.</p>
            </div>
          </div>
        </div>
        <ConversationSelectionBar scroller={scroller} active={active} />
      </ConversationScopeContext.Provider>,
    ),
  );
}

const words = (selector: string) => host.querySelector(selector)!.firstChild!;
const bar = () => host.querySelector('[role="toolbar"]');
const button = (name: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('[role="toolbar"] button')].find((b) => b.textContent === name)!;

function select(from: Node, start: number, to: Node, end: number) {
  act(() => {
    document.getSelection()!.setBaseAndExtent(from, start, to, end);
    document.dispatchEvent(new Event("selectionchange"));
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => (run(), 0));
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  quote.mockReset();
  askAside.mockReset();
  writeClipboard.mockClear();
  tts.read.mockClear();
  tts.enabled = true;
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("ConversationSelectionBar", () => {
  it("keeps the words as a to-do of the chat's project, and lets them go once saved", async () => {
    keepWordsAsTodo.mockResolvedValueOnce(false);
    show({ projectName: "shop-copy" });
    select(words("#first"), 4, words("#first"), 17);
    await act(async () => button("To-do").click());
    expect(keepWordsAsTodo).toHaveBeenLastCalledWith("shop-copy", "queue retries");
    expect(document.getSelection()!.toString()).toBe("queue retries");
    await act(async () => button("To-do").click());
    expect(keepWordsAsTodo).toHaveBeenCalledTimes(2);
    expect(document.getSelection()!.toString()).toBe("");
  });

  it("quotes just the words selected in a reply, and lets them go", () => {
    show();
    expect(bar()).toBeNull();
    select(words("#first"), 4, words("#first"), 17);
    act(() => button("Quote").click());
    expect(quote).toHaveBeenCalledWith("queue retries");
    expect(document.getSelection()!.toString()).toBe("");
  });

  it("asks aside from the reply the words are in, where the agent can fork", () => {
    show();
    select(words("#other"), 0, words("#other"), 8);
    act(() => button("Ask aside").click());
    expect(askAside).toHaveBeenCalledWith("a2", "All done");

    show({ askAside: undefined });
    select(words("#other"), 0, words("#other"), 8);
    expect(button("Ask aside")).toBeUndefined();
    expect(button("Quote")).toBeDefined();
  });

  it("copies the words and says so in place", async () => {
    show();
    select(words("#first"), 4, words("#first"), 9);
    await act(async () => button("Copy").click());
    expect(writeClipboard).toHaveBeenCalledWith("queue");
    expect(bar()!.textContent).toContain("Copied");
  });

  it("reads the words aloud from the chat they're in, and lets them go", () => {
    const origin = { projectName: "app", terminalId: "t1", label: "Queue" };
    show({ origin: () => origin });
    select(words("#first"), 4, words("#first"), 17);
    act(() => button("Read").click());
    expect(tts.read).toHaveBeenCalledWith({ text: "queue retries", parts: [0] }, null, origin);
    expect(document.getSelection()!.toString()).toBe("");
  });

  it("offers no Read while reading aloud is off", () => {
    tts.enabled = false;
    show();
    select(words("#first"), 4, words("#first"), 17);
    expect(button("Read")).toBeUndefined();
    expect(button("Copy")).toBeDefined();
  });

  it("stays away from prompts, and from words across two replies", () => {
    show();
    select(words("[data-entry=p1] p"), 0, words("[data-entry=p1] p"), 6);
    expect(bar()).toBeNull();
    select(words("#first"), 0, words("#other"), 3);
    expect(bar()).toBeNull();
  });

  it("takes a triple-click on a reply's last words, which ends past them", () => {
    show();
    select(words("#second"), 0, host.querySelector("#footer")!, 0);
    expect(bar()).not.toBeNull();
  });

  it("waits for the pointer, and a press that selects nothing new puts it away", () => {
    show();
    const pointer = (type: string) => act(() => void host.dispatchEvent(new PointerEvent(type, { bubbles: true })));
    pointer("pointerdown");
    select(words("#first"), 4, words("#first"), 9);
    expect(bar()).toBeNull();
    pointer("pointerup");
    expect(bar()).not.toBeNull();
    pointer("pointerdown");
    expect(bar()).toBeNull();
    pointer("pointerup");
    expect(bar()).toBeNull();
  });

  it("reads no selection while the chat is off screen", () => {
    show({}, false);
    select(words("#first"), 4, words("#first"), 9);
    expect(bar()).toBeNull();
  });
});
