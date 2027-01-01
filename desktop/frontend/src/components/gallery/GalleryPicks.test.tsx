// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));
vi.mock("../../../bridge/runtime", async (original) => ({
  ...(await original<typeof import("../../../bridge/runtime")>()),
  EventsOn: () => () => {},
}));
vi.mock("../../hooks/useGallerySync", () => ({ useGalleryOnScreen: () => {} }));
vi.mock("../../store/makingVideos", async (original) => ({
  ...(await original<typeof import("../../store/makingVideos")>()),
  useMakingVideos: () => [],
}));
const trash = vi.hoisted(() => vi.fn());
vi.mock("../../gallery/galleryTrash", () => ({ trashGalleryItems: trash, trashGalleryItem: vi.fn() }));
const copied = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../files/fileActions", async (original) => ({
  ...(await original<typeof import("../files/fileActions")>()),
  copyText: copied,
}));
const mentionAll = vi.hoisted(() => vi.fn());
vi.mock("../files/mentionInAgent", async (original) => ({
  ...(await original<typeof import("../files/mentionInAgent")>()),
  mentionAllInAgent: mentionAll,
}));
const starts = vi.hoisted(() => ({ list: [] as object[], open: vi.fn(async () => null) }));
vi.mock("../browser/usePickStarts", () => ({ usePickStarts: (_: string, wanted: boolean) => (wanted ? starts.list : []) }));
vi.mock("../browser/pickStarts", () => ({ openAgentTab: starts.open }));

const { useAppStore } = await import("../../store/app");
const { useGalleryStore } = await import("../../store/gallery");
const { useTerminalTargets } = await import("../../store/terminalTargets");
const { GalleryPage } = await import("./GalleryPage");

const now = Math.floor(Date.now() / 1000);
const item = (name: string, ago: number, project = "web") => ({
  kind: "image" as const, path: `/p/${name}`, at: now - ago, title: "", prompt: "", project, agent: "claude",
  model: "", cents: 0, bytes: 1, width: 100, height: 100, duration: null, poster: null, captions: null, chapters: [],
});

const tab = { id: "t", label: "Claude", emoji: "", historyKey: "t", agent: "claude" };

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  useTerminalTargets.setState({ byProject: { web: [tab] } });
  starts.list = [];
  useAppStore.setState({ projects: [], selected: "web" });
  useGalleryStore.setState({
    items: [item("a.png", 1), item("b.png", 2), item("c.png", 3), item("d.png", 4, "api")],
    loaded: true,
  });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  act(() => root.render(<GalleryPage home={null} shown />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

const tick = (name: string, shiftKey = false) =>
  act(() => void container.querySelector(`[role="checkbox"][aria-label="Pick ${name}"]`)!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey })));
const ticked = () => [...container.querySelectorAll('[role="checkbox"][aria-checked="true"]')].map((el) => el.getAttribute("aria-label")!.slice(5));
const bar = () => container.querySelector('[role="toolbar"]');
const action = (label: string) => [...bar()!.querySelectorAll("button")].find((b) => b.textContent === label)!;
const viewer = () => document.querySelector('[aria-label="About this file"]');

describe("picking files in the Gallery", () => {
  it("ticks instead of opening once something is ticked", () => {
    expect(bar()).toBeNull();
    tick("c.png");
    act(() => container.querySelector<HTMLElement>('button[aria-label="Pick a.png"][aria-pressed]')!.click());
    expect(ticked()).toEqual(["a.png", "c.png"]);
    expect(bar()!.textContent).toContain("2 picked");
    expect(viewer()).toBeNull();
    tick("a.png");
    tick("c.png");
    expect(bar()).toBeNull();
    act(() => container.querySelector<HTMLElement>('[aria-label="Open image a.png"]')!.click());
    expect(viewer()).not.toBeNull();
  });

  it("takes a range with Shift, and Escape lets go of it first", () => {
    const elsewhere = vi.fn();
    window.addEventListener("keydown", elsewhere);
    tick("a.png");
    tick("c.png", true);
    expect(ticked()).toEqual(["a.png", "b.png", "c.png"]);
    const escape = () => act(() => void document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    const page = vi.fn();
    document.addEventListener("keydown", page);
    escape();
    expect(ticked()).toEqual([]);
    expect(page).not.toHaveBeenCalled();
    escape();
    expect(page).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", page);
    window.removeEventListener("keydown", elsewhere);
  });

  it("puts every file into one message, in the order shown", () => {
    tick("c.png");
    tick("a.png");
    act(() => action("Use in prompt").click());
    expect(mentionAll).toHaveBeenCalledTimes(1);
    expect(mentionAll).toHaveBeenCalledWith("web", tab, ["/p/a.png", "/p/c.png"], true);
    expect(bar()).toBeNull();
  });

  it("says why they can't go into a message yet", () => {
    act(() => useTerminalTargets.setState({ byProject: {} }));
    tick("a.png");
    tick("b.png");
    expect(action("Use in prompt").disabled).toBe(true);
    expect(action("Use in prompt").title).toBe("Open a terminal in web to mention these files.");
  });

  it("starts an agent for them with no tab open", () => {
    act(() => useTerminalTargets.setState({ byProject: {} }));
    starts.list = [{ id: "cli:claude", label: "Claude", agent: "claude" }];
    tick("a.png");
    tick("b.png");
    const use = action("Use in a new Claude tab");
    expect(use.title).toBe("Starts Claude in web with all 2 files in its message box.");
    act(() => use.click());
    expect(starts.open).toHaveBeenCalledWith("web", starts.list[0]);
    expect(bar()).toBeNull();
  });

  it("copies the paths and trashes them all at once", () => {
    tick("b.png");
    tick("d.png");
    act(() => action("Copy paths").click());
    expect(copied).toHaveBeenCalledWith("/p/b.png\n/p/d.png", "2 paths copied");
    act(() => action("Move to Trash").click());
    expect(trash).toHaveBeenCalledTimes(1);
    expect(trash.mock.calls[0][0].map((i: { path: string }) => i.path)).toEqual(["/p/b.png", "/p/d.png"]);
    expect(bar()).toBeNull();
  });
});
