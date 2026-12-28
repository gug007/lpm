// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PromptItem } from "../../conversation/types";
import { ConversationAnswer } from "./ConversationAnswer";
import { ConversationPrompt } from "./ConversationPrompt";
import { ConversationStateProvider } from "./ConversationStateProvider";
import { ConversationScopeContext, type ConversationScope, type ConversationState } from "./conversationScope";

vi.mock("../../store/tts", async () => {
  const { create } = await import("zustand");
  return { useTTSStore: create<{ status: string; source: string | null }>(() => ({ status: "idle", source: null })) };
});
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../useMediaHttpBase", () => ({ useMediaHttpBase: () => ({ base: null, ready: true }) }));
vi.mock("./ConversationMarkdown", () => ({ ConversationMarkdown: ({ text }: { text: string }) => <p>{text}</p> }));
vi.mock("./ConversationPromptBubble", () => ({
  ConversationPromptBubble: ({ text, onContextMenu }: { text: string; onContextMenu?: () => void }) => (
    <p onContextMenu={onContextMenu}>{text}</p>
  ),
}));

const pin = vi.fn();
const scope = {
  quote: vi.fn(),
  scroller: { current: null },
  session: { provider: "claude", sessionId: "s" },
  projectName: "app",
  resolve: (path: string) => path,
  relative: (path: string) => path,
} as unknown as ConversationScope;

let host: HTMLDivElement;
let root: Root;

const show = (entry: ReactNode, over: Partial<ConversationState> = {}, canPin = true) =>
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={{ ...scope, pin: canPin ? pin : undefined }}>
        <ConversationStateProvider value={{ live: false, revealed: false, stopped: new Map(), ...over }}>
          <section className="conversation-surface">{entry}</section>
        </ConversationStateProvider>
      </ConversationScopeContext.Provider>,
    ),
  );
const rightClick = (text: string) =>
  act(() => {
    const el = [...host.querySelectorAll("p")].find((p) => p.textContent === text)!;
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  });
const menuItem = (label: string) =>
  [...host.querySelectorAll<HTMLElement>("[data-context-menu] button")].find((b) => b.textContent === label);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  pin.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("pins a reply from its right-click menu and from More, with all of its words", () => {
  show(<ConversationAnswer id="b" at={7} text="Done." lead={["First."]} leadIds={["a"]} reply />);
  rightClick("Done.");
  act(() => menuItem("Pin")!.click());
  expect(pin).toHaveBeenCalledWith({ id: "b", at: 7, text: "First.\n\nDone." });
  expect(host.querySelector('[aria-label="Pin"]')).toBeNull();
  act(() => host.querySelector<HTMLElement>('[aria-label="More"]')!.click());
  act(() => menuItem("Pin")!.click());
  expect(pin).toHaveBeenCalledTimes(2);
});

it("unpins a reply by the piece of it that was pinned while it was written", () => {
  show(<ConversationAnswer id="b" text="Done." lead={["First."]} leadIds={["a"]} reply />, { pinned: new Set(["a"]) });
  expect(host.textContent).toContain("Pinned");
  rightClick("Done.");
  act(() => menuItem("Unpin")!.click());
  expect(pin.mock.lastCall![0].id).toBe("a");
});

it("keeps each piece of a reply where a search that found it there leads", () => {
  show(<ConversationAnswer id="b" text="Done." lead={["First."]} leadIds={["a"]} reply />);
  const said = (id: string) => host.querySelector(`[data-entry="${id}"]`)?.querySelector("p")?.textContent;
  expect([said("a"), host.querySelector('[data-entry="b"]')?.textContent]).toEqual(["First.", expect.stringContaining("First.Done.")]);
});

it("pins a prompt, and tints the message a pin leads to", () => {
  const item: PromptItem = { id: "p", kind: "prompt", text: "Fix it", at: 3 };
  show(<ConversationPrompt item={item} />, { arrived: { id: "p", n: 1 } });
  expect(host.querySelector(".pin-arrived")).not.toBeNull();
  rightClick("Fix it");
  act(() => menuItem("Pin")!.click());
  expect(pin.mock.lastCall![0]).toMatchObject({ id: "p", at: 3, text: "Fix it" });
});

it("offers no pin where pins can't be kept", () => {
  show(<ConversationAnswer id="b" text="Done." reply />, {}, false);
  expect(host.querySelector('[aria-label="Pin"]')).toBeNull();
  rightClick("Done.");
  expect(menuItem("Copy")).toBeDefined();
  expect(menuItem("Pin")).toBeUndefined();
});
