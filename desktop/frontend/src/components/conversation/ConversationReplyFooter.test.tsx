// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import type { ReplyMeta } from "../../conversation/replyMeta";
import { useSettingsStore } from "../../store/settings";
import { ConversationAnswer } from "./ConversationAnswer";
import {
  ConversationScopeContext,
  ConversationStateContext,
  type ConversationScope,
  type ConversationState,
} from "./conversationScope";

const saved = vi.hoisted(() => [] as Record<string, unknown>[]);

vi.mock("../../store/tts", async () => {
  const { create } = await import("zustand");
  return { useTTSStore: create<{ status: string; source: string | null }>(() => ({ status: "idle", source: null })) };
});
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  LoadSettings: async () => ({}),
  SaveSettings: async (settings: Record<string, unknown>) => {
    saved.push(settings);
  },
}));
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../useMediaHttpBase", () => ({ useMediaHttpBase: () => ({ base: null, ready: true }) }));
vi.mock("./ConversationMarkdown", () => ({ ConversationMarkdown: ({ text }: { text: string }) => <p>{text}</p> }));

let container: HTMLDivElement;
let root: Root;
const scope = {
  quote: vi.fn(),
  scroller: { current: null },
  session: { provider: "claude", sessionId: "s" },
  projectName: "app",
  resolve: (path: string) => path,
  relative: (path: string) => path,
  openFile: vi.fn(),
  openDiff: vi.fn(),
  reviewChanges: vi.fn(),
} as unknown as ConversationScope;

const meta: ReplyMeta = {
  turn: {
    model: "claude-fable-5-2",
    effort: "high",
    tokens: {
      inputTokens: 1_201_000,
      cachedInputTokens: 1_200_000,
      cacheCreationInputTokens: 0,
      cacheReadInputTokens: 1_200_000,
      outputTokens: 18_400,
      reasoningTokens: 0,
      totalTokens: 1_219_400,
    },
  },
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  saved.length = 0;
  useSettingsStore.setState({ replyFooter: undefined });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

const state = createStore<ConversationState>(() => ({ live: false, revealed: false, stopped: new Map() }));

function show(shown: ReplyMeta = meta, terminalId?: string) {
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={{ ...scope, terminalId }}>
        <ConversationStateContext.Provider value={state}>
          <ConversationAnswer id="t" text="Done." reply latest meta={shown} />
        </ConversationStateContext.Provider>
      </ConversationScopeContext.Provider>,
    ),
  );
}

const button = (label: string) => container.querySelector<HTMLElement>(`[aria-label="${label}"]`);
const byText = (text: string) =>
  [...container.querySelectorAll<HTMLElement>("button")].find((el) => el.textContent?.trim() === text);
const click = (el: HTMLElement | null | undefined) => act(() => el?.click());

describe("a reply's footer", () => {
  it("leaves tokens and cost out until they're turned on", () => {
    show();
    expect(container.textContent).toContain("Fable 5.2");
    expect(container.textContent).not.toContain("tokens");
    act(() => useSettingsStore.setState({ replyFooter: { items: { tokens: true } } }));
    expect(container.textContent).toContain("18k tokens");
  });

  it("moves a hidden button into the ⋯ menu, which opens the footer panel", async () => {
    useSettingsStore.setState({ replyFooter: { items: { copy: false } } });
    show();
    expect(button("Copy")).toBeNull();
    click(button("More"));
    expect(byText("Copy")).toBeTruthy();
    click(byText("Customize footer…"));
    expect(container.querySelector('[role="dialog"][aria-label="Reply footer"]')).toBeTruthy();
    await act(async () => button("Copy")?.click());
    expect(saved.at(-1)).toHaveProperty("replyFooter", undefined);
  });

  it("waits for the pointer under On hover", () => {
    useSettingsStore.setState({ replyFooter: { show: "hover" } });
    show();
    expect(button("More")?.closest(".opacity-0")).toBeTruthy();
  });

  it("says what the turn came to on one line, its files opening under the reply", () => {
    const files = [
      { path: "/app/src/a.ts", name: "a.ts", added: 30, removed: 4 },
      { path: "/app/src/b.ts", name: "b.ts", added: 12, removed: 3 },
    ];
    show({ ...meta, worked: 134, files });
    const line = container.querySelector("p[data-find-skip]")?.textContent ?? "";
    expect(line).toMatch(/^·Worked 2m 14s·2 files\+42−7·Fable 5\.2·High/);
    const chip = [...container.querySelectorAll<HTMLButtonElement>("p[data-find-skip] button")][0];
    expect(chip?.textContent).toContain("2 files");
    expect(chip?.getAttribute("aria-expanded")).toBe("false");
    click(chip);
    expect(chip?.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(chip!.getAttribute("aria-controls")!)?.contains(byText("Review changes")!)).toBe(true);
    act(() => useSettingsStore.setState({ replyFooter: { items: { files: false, worked: false } } }));
    expect(container.textContent).not.toContain("Worked");
    expect(byText("Review changes")).toBeUndefined();
  });

  it("leaves the time worked to the work line over the reply", () => {
    show({ ...meta, worked: 134, workLine: true });
    const line = container.querySelector("p[data-find-skip]")?.textContent ?? "";
    expect(line).not.toContain("Worked");
    expect(line).toMatch(/^·Fable 5\.2·High/);
  });

  it("says Undo right after the files it takes back, and in full without them", () => {
    const files = [{ path: "/app/src/a.ts", name: "a.ts", added: 30, removed: 4 }];
    const undoable = { ...meta, files, undo: { checkpoint: "c1", prompt: "Fix the header" } };
    const line = () => button("Undo this turn")?.closest("div")?.textContent;
    show(undoable, "term");
    expect(line()).toMatch(/^·1 file\+30−4Undo·Fable 5\.2·High/);
    act(() => useSettingsStore.setState({ replyFooter: { items: { files: false } } }));
    expect(line()).toMatch(/^Undo this turn·Fable 5\.2·High/);
    act(() => useSettingsStore.setState({ replyFooter: { items: { files: false, model: false, effort: false } } }));
    expect(line()).toBe("Undo this turn");
    show(undoable);
    expect(button("Undo this turn")).toBeNull();
  });
});
