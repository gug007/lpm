// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import type { AnswerVideo } from "../../../conversation/answerVideo";
import { useAnswerVideoStore } from "../../../store/answerVideo";
import { useSettingsStore } from "../../../store/settings";
import { ConversationAnswer } from "../ConversationAnswer";
import {
  ConversationScopeContext,
  ConversationStateContext,
  type ConversationScope,
  type ConversationState,
} from "../conversationScope";

vi.mock("../../../store/tts", async () => {
  const { create } = await import("zustand");
  return { useTTSStore: create<{ status: string; source: string | null }>(() => ({ status: "idle", source: null })) };
});
vi.mock("../../../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  LoadSettings: async () => ({}),
  SaveSettings: async () => {},
}));
vi.mock("../../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../useMediaHttpBase", () => ({ useMediaHttpBase: () => ({ base: null, ready: true }) }));
vi.mock("../ConversationMarkdown", () => ({ ConversationMarkdown: ({ text }: { text: string }) => <p>{text}</p> }));

let container: HTMLDivElement;
let root: Root;
const start = vi.fn();
const remove = vi.fn();
const fork = vi.fn();
const edit = vi.fn();
const scope = {
  quote: vi.fn(),
  edit,
  fork,
  video: { start, remove },
  scroller: { current: null },
  session: { provider: "claude", sessionId: "s" },
  projectName: "app",
  resolve: (path: string) => path,
  relative: (path: string) => path,
} as unknown as ConversationScope;

const making: AnswerVideo = { id: "v", item: "t", depth: "steps", stage: "making", step: 1, startedAt: Date.now() };
const ready: AnswerVideo = {
  ...making,
  stage: "ready",
  title: "How a coupon gets applied",
  media: {
    path: "/v/v.mp4",
    kind: "video",
    made: true,
    duration: 68,
    chapters: [
      { at: 0, title: "Typed" },
      { at: 30, title: "Taken off" },
    ],
  },
  lines: [{ at: 0, text: "A coupon is checked twice." }],
};

function show(state: Partial<ConversationState> = {}, extra: Partial<ConversationScope> = {}, reply = true) {
  const store = createStore<ConversationState>(() => ({ live: false, revealed: false, stopped: new Map(), ...state }));
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={{ ...scope, ...extra }}>
        <ConversationStateContext.Provider value={store}>
          <ConversationAnswer id="t" text="Done." reply={reply} latest meta={reply ? {} : undefined} />
        </ConversationStateContext.Provider>
      </ConversationScopeContext.Provider>,
    ),
  );
}
const withVideo = (video: AnswerVideo) => show({ videos: new Map([["t", video]]) });

const button = (label: string) => container.querySelector<HTMLElement>(`[aria-label="${label}"]`);
const byText = (text: string) =>
  [...container.querySelectorAll<HTMLElement>("button")].find((el) => el.textContent?.trim() === text);
const click = (el: HTMLElement | null | undefined) => act(() => el?.click());
const row = () => [...container.querySelectorAll("button[aria-label]")].map((el) => el.getAttribute("aria-label"));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  HTMLMediaElement.prototype.canPlayType = () => "maybe";
  vi.clearAllMocks();
  useSettingsStore.setState({ replyFooter: undefined, videoDepth: undefined });
  useAnswerVideoStore.setState({ open: null, find: null });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe("the row under a reply", () => {
  it("offers a video and a fork by default", () => {
    show();
    expect(row()).toEqual(expect.arrayContaining(["Copy", "Explain in a video", "Quote in reply", "Fork session", "More"]));
    click(button("Fork session"));
    expect(fork).toHaveBeenCalledWith("t");
    click(button("More"));
    expect(byText("Fork session")).toBeUndefined();
  });

  it("puts both in the ⋯ menu when they're turned off", () => {
    useSettingsStore.setState({ replyFooter: { items: { fork: false, video: false } } });
    show();
    expect(button("Fork session")).toBeNull();
    click(button("More"));
    click(byText("Fork session"));
    expect(fork).toHaveBeenCalledWith("t");
    click(button("More"));
    click(byText("Explain in a video"));
    expect(start).toHaveBeenCalledWith("t", "idea");
  });

  it("leaves them out where the chat has none, and for words in the middle of a turn", () => {
    show({}, { fork: undefined, video: undefined });
    expect(button("Fork session")).toBeNull();
    expect(button("Explain in a video")).toBeNull();
    show({}, {}, false);
    expect(button("Fork session")).toBeNull();
    expect(button("Explain in a video")).toBeNull();
  });

  it("starts as deep as the last one", () => {
    useSettingsStore.setState({ videoDepth: "code" });
    show();
    click(button("Explain in a video"));
    expect(start).toHaveBeenCalledWith("t", "code");
  });

  it("stays, saying why, where none can be made", () => {
    show({ videosOff: "Videos record on a Mac" });
    const off = button("Explain in a video. Videos record on a Mac");
    expect(off?.getAttribute("aria-disabled")).toBe("true");
    click(off);
    expect(start).not.toHaveBeenCalled();
  });
});

describe("an answer's video", () => {
  it("says which step it's on, and stops", () => {
    withVideo(making);
    expect(container.textContent).toContain("Making a video of this answer");
    expect(container.textContent).toContain("Recording the voice · just started");
    expect(button("Explain in a video")).toBeNull();
    click(byText("Stop"));
    expect(remove).toHaveBeenCalledWith("v");
  });

  it("opens in place once it's ready, and asks about a moment", () => {
    withVideo(ready);
    expect(container.textContent).toContain("How a coupon gets applied");
    expect(container.textContent).toContain("1:08 · 2 chapters");
    click(byText("Watch"));
    expect(container.querySelector("video")).toBeTruthy();
    click(byText("Ask about 0:00"));
    expect(edit).toHaveBeenCalledWith("At 0:00 in the video (“A coupon is checked twice.”): ");
    click(byText("Close"));
    expect(container.querySelector("video")).toBeNull();
    click(button("Watch the video"));
    expect(container.querySelector("video")).toBeTruthy();
  });

  it("says where it stopped, and tries again as deep as before", () => {
    withVideo({ ...making, stage: "failed" });
    expect(container.textContent).toContain("It stopped while recording the voice");
    click(byText("Try again"));
    expect(start).toHaveBeenCalledWith("t", "steps");
    click(button("Dismiss"));
    expect(remove).toHaveBeenCalledWith("v");
  });
});
