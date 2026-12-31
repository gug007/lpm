// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import type { AnswerVideo } from "../../../conversation/answerVideo";
import { useAnswerVideoStore } from "../../../store/answerVideo";
import { forgetVideoPlaces, keepVideoPlace, videoPlace } from "../../../conversation/videoPlace";
import { revealLabel } from "../../../machineWords";
import { useSettingsStore } from "../../../store/settings";
import { useVideoPlayerStore } from "../../../store/videoPlayer";
import { HERE, patchVideoSetup } from "../../../store/videoSetup";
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
vi.mock("../../videoSettings/videoSpeech", () => ({
  VIDEO_SPEECH: {
    models: async () => [{ id: "gpt-4o-mini-tts", provider: "openai", centsPerMinute: 1.5, defaultVoice: "marin", isDefault: true }],
  },
}));
vi.mock("../../useMediaHttpBase", () => ({ useMediaHttpBase: () => ({ base: null, ready: true }) }));
vi.mock("../ConversationMarkdown", () => ({ ConversationMarkdown: ({ text }: { text: string }) => <p>{text}</p> }));

let container: HTMLDivElement;
let root: Root;
const start = vi.fn();
const remake = vi.fn();
const remove = vi.fn();
const fork = vi.fn();
const edit = vi.fn();
const scope = {
  quote: vi.fn(),
  edit,
  fork,
  video: { start, remake, remove },
  scroller: { current: null },
  session: { provider: "claude", sessionId: "s" },
  projectName: "app",
  resolve: (path: string) => path,
  relative: (path: string) => path,
} as unknown as ConversationScope;

const making: AnswerVideo = { id: "v", item: "t", depth: "steps", quality: "normal", stage: "making", step: 1, startedAt: Date.now() };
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
const byText = (text: string, within: ParentNode = container) =>
  [...within.querySelectorAll<HTMLElement>("button")].find((el) => el.textContent?.trim() === text);
const click = (el: HTMLElement | null | undefined) => act(() => el?.click());
const row = () => [...container.querySelectorAll("button[aria-label]")].map((el) => el.getAttribute("aria-label"));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  HTMLMediaElement.prototype.canPlayType = () => "maybe";
  vi.clearAllMocks();
  useSettingsStore.setState({ replyFooter: undefined, videoDepth: undefined, videoQuality: undefined, videoNarrator: undefined });
  useAnswerVideoStore.setState({ open: null, find: null });
  useVideoPlayerStore.setState({ speed: 1, captions: false });
  localStorage.clear();
  forgetVideoPlaces();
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
    expect(start).toHaveBeenCalledWith("t", "idea", "normal");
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
    expect(start).toHaveBeenCalledWith("t", "code", "normal");
  });

  it("stays, saying why, where none can be made", () => {
    show({ videosOff: "Reconnect to continue" });
    const off = button("Explain in a video. Reconnect to continue");
    expect(off?.getAttribute("aria-disabled")).toBe("true");
    click(off);
    expect(start).not.toHaveBeenCalled();
  });
});

describe("the quality of an answer's video", () => {
  const option = (name: string) => [...document.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent === name);
  const depth = (label: string) => document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  const onCard = () => document.querySelector(".tooltip-in");
  const closeCard = () =>
    act(() => {
      button("Explain in a video")!.parentElement!.dispatchEvent(
        new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }),
      );
      vi.advanceTimersByTime(1000);
    });
  function openCard() {
    const trigger = button("Explain in a video")!.parentElement!;
    act(() => {
      trigger.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }));
      vi.advanceTimersByTime(1000);
    });
  }
  beforeEach(() => {
    vi.useFakeTimers();
    patchVideoSetup(HERE, { parts: [{ id: "skill", ready: true, needsHomebrew: false }] });
  });
  afterEach(() => vi.useRealTimers());

  it("is picked on the card with how deep it goes, which stays up until its button starts the video", async () => {
    show();
    openCard();
    expect(option("Normal5–15 min")?.getAttribute("aria-pressed")).toBe("true");
    expect(depth("Main idea, 1 min")?.getAttribute("aria-pressed")).toBe("true");
    click(option("LowFastest"));
    expect(onCard()?.textContent).toContain("On-screen text isn't checked");
    click(depth("Step by step, 2–3 min"));
    expect(depth("Main idea, 1 min")?.getAttribute("aria-pressed")).toBe("false");
    expect(start).not.toHaveBeenCalled();
    await act(async () => option("Make a 2–3 min video")!.click());
    expect(start).toHaveBeenCalledWith("t", "steps", "low");
    expect(useSettingsStore.getState().videoDepth).toBe("steps");
    expect(onCard()).toBeNull();
    openCard();
    expect(onCard()?.textContent).toContain("Your default");
  });

  it("starts what the card has picked from the camera too, and forgets it once the card is gone", () => {
    show();
    openCard();
    click(depth("Through the code, 2–3 min"));
    click(option("HighSharpest"));
    click(button("Explain in a video"));
    expect(start).toHaveBeenLastCalledWith("t", "code", "high");
    act(() => useSettingsStore.setState({ videoDepth: undefined }));
    closeCard();
    click(button("Explain in a video"));
    expect(start).toHaveBeenLastCalledWith("t", "idea", "normal");
  });

  it("is priced for the length picked", async () => {
    useSettingsStore.setState({ videoNarrator: "openai" });
    show();
    openCard();
    await act(async () => {});
    expect(onCard()?.textContent).toContain("Marin · voice about 2¢");
    click(depth("Step by step, 2–3 min"));
    expect(onCard()?.textContent).toContain("Marin · voice about 4–6¢");
  });

  it("leaves the narrator out for a chat on another computer, whose voice it isn't", () => {
    show();
    openCard();
    expect(depth("Video settings")).not.toBeNull();
    closeCard();
    patchVideoSetup("0123abcd", { parts: [{ id: "skill", ready: true, needsHomebrew: false }] });
    show({}, { projectName: "peer-0123abcd-app" });
    openCard();
    expect(onCard()?.textContent).toContain("Make a 1 min video");
    expect(depth("Video settings")).toBeNull();
  });

  it("can be bettered in one click when it's low, and in the menu to any that's better", () => {
    withVideo({ ...ready, quality: "low" });
    click(byText("Make it sharper"));
    expect(remake).toHaveBeenCalledWith("v", "normal");
    click(button("Video options"));
    const rows = () => [...document.querySelectorAll<HTMLElement>("button")].map((b) => b.textContent);
    expect(rows()).toEqual(
      expect.arrayContaining([
        "Make it againLow",
        "Make it in Normal qualityKeeps the script and the voice",
        "Make it in High qualityKeeps the script and the voice",
      ]),
    );
    click(option("Make it in High qualityKeeps the script and the voice"));
    expect(remake).toHaveBeenCalledWith("v", "high");
    click(button("Video options"));
    click(option("Make it againLow"));
    expect(start).toHaveBeenCalledWith("t", "steps", "low");
  });

  it("has nothing better to offer for the best, or where the computer can't be asked", () => {
    withVideo({ ...ready, quality: "high" });
    expect(byText("Make it sharper")).toBeUndefined();
    click(button("Video options"));
    expect(document.body.textContent).toContain("Make it again");
    expect(document.body.textContent).not.toContain("Make it in");
    withVideo({ ...ready, quality: undefined });
    expect(document.body.textContent).not.toContain("quality");
    expect(document.body.textContent).not.toContain("Make it in");
  });
});

describe("an answer's video", () => {
  const player = () => container.querySelector("video");
  const poster = () => button("Play How a coupon gets applied");
  const over = (el: HTMLElement, share: number) => {
    el.getBoundingClientRect = () => ({ left: 0, width: 640 }) as DOMRect;
    act(() => {
      el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse", clientX: 640 * share }));
      vi.advanceTimersByTime(200);
    });
  };

  it("is shown in the player it will be while it's made, and stops", () => {
    withVideo({ ...making, still: "/v/frames/01.jpg" });
    expect(container.textContent).toContain("Making a video of this answer");
    expect(container.textContent).toContain("Recording the voice");
    expect(container.textContent).toContain("just started");
    expect(container.querySelector("img")?.getAttribute("src")).toContain(encodeURIComponent("/v/frames/01.jpg"));
    expect(button("Explain in a video")).toBeNull();
    click(byText("Stop"));
    expect(remove).toHaveBeenCalledWith("v");
  });

  it("says how far it is and when it's ready", () => {
    const now = { label: "Rendering the video", percent: 62, endsAt: Date.now() + 118_000 };
    withVideo({ ...making, step: 3, now });
    for (const said of ["Rendering the video", "62%", "2 min left"]) expect(container.textContent).toContain(said);
    const filled = [...container.querySelectorAll<HTMLElement>("[style*='width: '] ")].map((el) => el.style.width);
    expect(filled.filter((w) => w.endsWith("%"))).toEqual(["100%", "100%", "100%", "62%"]);
    expect(button("Making a video · Rendering the video")).not.toBeNull();
  });

  it("plays in place, the only button for it, and asks about a moment", () => {
    withVideo(ready);
    expect(container.textContent).toContain("1:08");
    expect(byText("Watch")).toBeUndefined();
    expect(row()).not.toContain("Watch the video");
    expect(player()).toBeNull();
    click(poster());
    expect(player()).toBeTruthy();
    click(byText("Ask about 0:00"));
    expect(edit).toHaveBeenCalledWith("At 0:00 in the video (“A coupon is checked twice.”): ");
  });

  it("looks through the video as the mouse moves across it", () => {
    vi.useFakeTimers();
    withVideo(ready);
    over(poster()!, 0.5);
    expect(container.textContent).toContain("0:34 · Taken off");
    expect(player()?.muted).toBe(true);
    act(() => void poster()!.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body })));
    expect(container.textContent).not.toContain("Taken off");
    expect(player()).toBeNull();
    vi.useRealTimers();
  });

  it("shows where it was left, and goes on from there", () => {
    keepVideoPlace("/v/v.mp4", 37, 68);
    withVideo(ready);
    expect(button("Play How a coupon gets applied, 0:31 left")?.textContent).toContain("0:31 left");
    click(button("Play How a coupon gets applied, 0:31 left"));
    act(() => void player()!.dispatchEvent(new Event("loadedmetadata")));
    expect(player()!.currentTime).toBe(37);
  });

  it("goes on from where its full window was left", () => {
    withVideo(ready);
    click(poster());
    click(button("Full window"));
    const large = document.querySelector<HTMLVideoElement>("video[controls]")!;
    Object.defineProperty(large, "duration", { value: 68 });
    large.currentTime = 41;
    act(() => void large.dispatchEvent(new Event("timeupdate", { bubbles: true })));
    click(document.querySelector<HTMLElement>('[aria-label="Close"]'));
    expect(document.querySelector("video[controls]")).toBeNull();
    expect(player()!.currentTime).toBe(41);
    expect(container.textContent).toContain("0:41 / 1:08");
    expect(videoPlace("/v/v.mp4")).toBe(41);
  });

  it("offers to show its file only where the file is", () => {
    withVideo(ready);
    click(button("Video options"));
    expect(byText("Make it again", document)).toBeDefined();
    expect(byText(revealLabel(), document)).toBeDefined();
    show({ videos: new Map([["t", ready]]) }, { resolve: (path) => `/@peer-0123abcd${path}` });
    expect(byText("Make it again", document)).toBeDefined();
    expect(byText(revealLabel(), document)).toBeUndefined();
  });

  it("says a newer one didn't finish under the one that's back, until that's dismissed", () => {
    withVideo({ ...ready, unfinished: { id: "v2", why: "It stopped while recording the voice" } });
    expect(poster()).not.toBeNull();
    expect(container.textContent).toContain("The new video didn’t finish · It stopped while recording the voice");
    click(button("Dismiss"));
    expect(remove).toHaveBeenCalledWith("v2");
    withVideo(ready);
    expect(container.textContent).not.toContain("didn’t finish");
  });

  it("plays at the speed picked, with what it says over it", () => {
    withVideo(ready);
    click(poster());
    click(button("Speed, 1×"));
    click(document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')[1]);
    expect(player()!.playbackRate).toBe(1.25);
    expect(container.textContent).not.toContain("A coupon is checked twice.");
    click(button("Captions"));
    expect(container.textContent).toContain("A coupon is checked twice.");
  });

  it("doesn't start by itself when its row is drawn again", () => {
    withVideo(ready);
    click(poster());
    act(() => void player()!.dispatchEvent(new Event("timeupdate")));
    act(() => root.render(null));
    withVideo(ready);
    expect(player()).toBeNull();
    expect(poster()).not.toBeNull();
  });

  it("plays once its row is drawn when it's asked for from elsewhere", () => {
    act(() => useAnswerVideoStore.setState({ open: "v" }));
    withVideo(ready);
    expect(player()).not.toBeNull();
  });

  it("says where it stopped, and tries again as it was asked for", () => {
    withVideo({ ...making, stage: "failed", quality: "low" });
    expect(button("The video didn’t finish")).not.toBeNull();
    expect(container.textContent).toContain("It stopped while recording the voice");
    click(byText("Try again"));
    expect(start).toHaveBeenCalledWith("t", "steps", "low");
    click(button("Dismiss"));
    expect(remove).toHaveBeenCalledWith("v");
  });
});
