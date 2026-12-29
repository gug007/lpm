// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const open = vi.hoisted(() => vi.fn());
vi.mock("../openMakingVideo", () => ({ openMakingVideo: open }));
vi.mock("../../bridge/commands", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn(async () => [])) }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn(() => () => {})) }));

import type { MakingVideo } from "../makingVideos";
import type { SidebarAgentRow } from "../sidebarAgents";
import { useGalleryStore } from "../store/gallery";
import { useMakingVideosStore } from "../store/makingVideos";
import { useSettingsStore } from "../store/settings";
import { CLOSE_DELAY_MS, OPEN_DELAY_MS } from "../hooks/useHoverPopup";
import { SidebarAgentRows } from "./SidebarAgentRows";
import { SidebarRowVideos } from "./SidebarRowVideos";

let container: HTMLDivElement;
let root: Root;
const onOpenAgent = vi.fn();
const MINUTE = 60_000;

const video = (id: string, extra: Partial<MakingVideo> = {}): MakingVideo => ({
  id,
  project: "web",
  title: `Video ${id}`,
  stage: "making",
  step: 3,
  startedAt: Date.now() - 2 * MINUTE,
  now: { label: "Rendering the video", percent: 62, endsAt: Date.now() + 5 * MINUTE },
  terminalId: "t1",
  answer: false,
  ...extra,
});
const script = (id: string, extra: Partial<MakingVideo> = {}) => video(id, { step: 0, now: undefined, ...extra });
const ready = (id: string) => video(id, { stage: "ready", now: undefined, duration: 48, endedAt: Date.now() });
const agent = (id: string, over: Partial<SidebarAgentRow> = {}): SidebarAgentRow => ({
  key: id,
  keys: [id],
  state: "working",
  title: `Task ${id}`,
  provider: "Claude Code",
  shared: [],
  holdsError: false,
  terminalId: id,
  since: Date.now() - 16 * MINUTE,
  ...over,
});
const paused = (id: string) => agent(id, { pause: { since: Date.now(), shells: ["Render"], key: id } });

const rows = (videos: MakingVideo[], agents: SidebarAgentRow[]) => {
  act(() => useMakingVideosStore.setState({ videos }));
  act(() => root.render(<SidebarAgentRows projectName="web" agents={agents} onOpenAgent={onOpenAgent} />));
};
const line = (id: string) => container.querySelector<HTMLElement>(`[data-agent-row="${id}"]`)!;
const mark = (id: string) => line(id).parentElement!.querySelector<HTMLElement>("[data-video-mark]");
const pointer = (el: Element, type: string, at: PointerEventInit = {}) =>
  act(() => void el.dispatchEvent(new PointerEvent(type, { bubbles: true, ...at })));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const point = (id: string) => {
  pointer(document.body, "pointermove");
  pointer(mark(id)!, "pointerover");
  wait(OPEN_DELAY_MS);
};
const leave = (id: string) => pointer(mark(id)!, "pointerout");
const cards = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')];
const items = () => [...document.querySelectorAll<HTMLElement>("[data-video-card]")];
const said = (item: HTMLElement) => [...item.querySelectorAll("span")].filter((s) => !s.children.length && s.textContent).map((s) => s.textContent);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.useFakeTimers({ now: new Date(2026, 11, 26, 21, 29) });
  open.mockReset();
  onOpenAgent.mockReset();
  useGalleryStore.setState({ seenAt: 0 });
  useMakingVideosStore.setState({ videos: [], opened: new Set() });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("a video on the row of the agent making it", () => {
  it("adds no row, and marks only its own tab's", () => {
    rows([video("a")], [paused("t1"), agent("t2")]);
    expect(container.querySelectorAll("[data-agent-row]")).toHaveLength(2);
    expect(mark("t1")?.dataset.videoMark).toBe("making");
    expect(mark("t2")).toBeNull();
  });

  it("says how long is left in place of the shell a paused agent waits on", () => {
    rows([video("a")], [paused("t1")]);
    expect(line("t1").textContent).toBe("Task t15 min left");
    expect(line("t1").querySelector("[data-agent-shells]")).toBeNull();
  });

  it("leaves a working agent its clock", () => {
    rows([video("a")], [agent("t1")]);
    expect(line("t1").textContent).toBe("Task t116m");
    expect(mark("t1")).not.toBeNull();
  });

  it("goes to the video from the mark, not to the tab, and is gone once opened", () => {
    rows([ready("a")], [agent("t1", { state: "done" })]);
    expect(line("t1").textContent).toBe("Task t10:48");
    act(() => mark("t1")!.click());
    expect(open.mock.calls[0][0].id).toBe("a");
    expect(onOpenAgent).not.toHaveBeenCalled();
    act(() => useMakingVideosStore.getState().open(["a"]));
    expect(mark("t1")).toBeNull();
  });

  it("counts two from one tab, and speaks for the one ready first or that ended", () => {
    const later = video("b", { now: { label: "Rendering the video", percent: 10, endsAt: Date.now() + 9 * MINUTE } });
    rows([script("c"), later, video("a")], [paused("t1")]);
    expect(line("t1").textContent).toBe("Task t13 · 5 min left");
    rows([video("a"), video("d", { stage: "failed", now: undefined, error: "No page there" })], [paused("t1")]);
    expect(line("t1").textContent).toBe("Task t12 · didn’t finish");
    expect(mark("t1")!.dataset.videoMark).toBe("failed");
  });

  it("keeps a seen agent's row out of the fold", () => {
    act(() => useSettingsStore.setState({ seenAgentsShown: 1 }));
    const seen = [1, 2, 3].map((n) => agent(`t${n}`, { state: "done", seenAt: n }));
    rows([], seen);
    expect(line("t1")).toBeNull();
    rows([video("a")], seen);
    expect(mark("t1")).not.toBeNull();
    expect(line("t2")).toBeNull();
    act(() => useSettingsStore.setState({ seenAgentsShown: undefined }));
  });
});

describe("the card of a video's mark", () => {
  it("says the time left first, when that is and what it's doing", () => {
    rows([video("a")], [paused("t1")]);
    expect(cards()).toEqual([]);
    point("t1");
    expect(said(items()[0])).toEqual([
      "5 min left",
      expect.stringMatching(/^Ready around (21:34|9:34.PM)$/),
      "Video a",
      "Rendering the video · 62%",
    ]);
    leave("t1");
    wait(CLOSE_DELAY_MS);
    expect(cards()).toEqual([]);
  });

  it("counts down while it's open", () => {
    rows([video("a")], [paused("t1")]);
    point("t1");
    wait(2 * MINUTE);
    pointer(mark("t1")!, "pointerover");
    expect(said(items()[0])[0]).toBe("3 min left");
  });

  it("says what it's doing while nobody knows how long is left", () => {
    rows([script("a")], [paused("t1")]);
    point("t1");
    expect(said(items()[0])).toEqual(["Writing the script", "2 min so far", "Video a", "Step 1 of 4"]);
  });

  it("says why one didn't finish", () => {
    rows([video("a", { stage: "failed", step: 1, now: undefined, error: "No page there" })], [paused("t1")]);
    point("t1");
    expect(said(items()[0])).toEqual([
      "Didn’t finish",
      "No page there",
      "Video a",
      "Stopped while recording the voice",
    ]);
  });

  it("lists every video of the chat, and goes to the one clicked", () => {
    rows([script("c"), video("a"), ready("d")], [paused("t1")]);
    point("t1");
    expect(line("t1").textContent).toBe("Task t11 of 3 ready");
    expect(cards()[0].getAttribute("aria-label")).toBe("3 videos");
    expect(items().map((i) => said(i)[0])).toEqual(["Ready", "5 min left", "Writing the script"]);
    act(() => items()[2].click());
    expect(open.mock.calls[0][0].id).toBe("c");
    expect(cards()).toEqual([]);
    expect(onOpenAgent).not.toHaveBeenCalled();
  });

  it("waits for the pointer to reach it, and closes on Escape", () => {
    rows([video("a")], [paused("t1")]);
    point("t1");
    leave("t1");
    pointer(cards()[0], "pointerover");
    wait(CLOSE_DELAY_MS * 2);
    expect(cards()).toHaveLength(1);
    act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(cards()).toEqual([]);
  });

  it("makes way for the next mark's", () => {
    rows([video("a"), video("b", { terminalId: "t2" })], [paused("t1"), paused("t2")]);
    point("t1");
    leave("t1");
    point("t2");
    expect(items().map((i) => i.dataset.videoCard)).toEqual(["b"]);
  });
});

describe("a video on its project's row", () => {
  const show = (videos: MakingVideo[], listed: SidebarAgentRow[]) => {
    act(() => useMakingVideosStore.setState({ videos }));
    act(() => root.render(<SidebarRowVideos projectName="web" listed={listed} />));
  };

  it("takes the videos no agent below shows", () => {
    show([video("a"), video("b", { terminalId: "t2" }), video("c", { project: "api" })], []);
    expect(container.textContent).toBe("2 · 5 min left");
    show([video("a"), script("b", { terminalId: "t2" })], [paused("t1")]);
    expect(container.textContent).toBe("script");
    show([video("a")], [paused("t1")]);
    expect(container.innerHTML).toBe("");
  });

  it("opens the card from its time too, which the row's menu slides under the pointer", () => {
    show([video("a")], []);
    pointer(document.body, "pointermove");
    pointer(container.querySelector("[data-video-tag]")!, "pointerover");
    wait(OPEN_DELAY_MS);
    expect(items()).toHaveLength(1);
  });

  it("takes one whose tab is closed, or that never had one", () => {
    show([video("a", { terminalId: undefined })], [agent("x", { terminalId: null })]);
    expect(container.textContent).toBe("5 min left");
  });
});
