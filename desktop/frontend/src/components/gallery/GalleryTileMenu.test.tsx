// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  copyImage: vi.fn(async () => {}),
  copyText: vi.fn(async () => {}),
  copyPath: vi.fn(async () => {}),
  reveal: vi.fn(async () => {}),
  trash: vi.fn(),
  mention: vi.fn(),
  starts: [] as object[],
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../conversation/media/copyImage", () => ({ copyImage: calls.copyImage }));
vi.mock("../files/fileActions", () => ({
  copyText: calls.copyText,
  copyAbsolutePath: calls.copyPath,
  revealInFinder: calls.reveal,
}));
vi.mock("../files/mentionInAgent", async (original) => ({
  ...(await original<typeof import("../files/mentionInAgent")>()),
  mentionAllInAgent: calls.mention,
}));
vi.mock("../browser/usePickStarts", () => ({ usePickStarts: (_: string, wanted: boolean) => (wanted ? calls.starts : []) }));
vi.mock("../../gallery/galleryTrash", () => ({ trashGalleryItem: calls.trash }));
vi.mock("../../machineWords", () => ({ revealLabel: () => "Reveal in Finder" }));
vi.mock("../../notifications/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import type { GalleryItem } from "../../gallery/galleryModel";
import { useTerminalTargets } from "../../store/terminalTargets";
import { GalleryTileMenu } from "./GalleryTileMenu";

const tab = { id: "t-1", label: "Claude", emoji: "", historyKey: "k-1", agent: "claude" };

const picture = {
  kind: "image",
  path: "/work/web/hero.png",
  prompt: "A fox",
  project: "web",
  title: "",
  chapters: [],
} as unknown as GalleryItem;

let host: HTMLDivElement;
let root: Root;
const onClose = vi.fn();

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  calls.starts = [];
  useTerminalTargets.setState({ byProject: { web: [tab] } });
  onClose.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

const show = (item = picture, image: string | null = "media://hero") =>
  act(() =>
    root.render(
      <GalleryTileMenu x={10} y={10} item={item} image={image} project="web" projectName={(p) => p} onClose={onClose} />,
    ),
  );
const items = () => [...document.querySelectorAll("button")].map((b) => b.textContent);
const press = (label: string) =>
  act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === label)!.click());

describe("a Gallery picture's menu", () => {
  it("does what the viewer can, and copies the picture", () => {
    show();
    expect(items()).toEqual([
      "Use in prompt",
      "Copy image",
      "Copy prompt",
      "Copy path",
      "Reveal in Finder",
      "Move to Trash",
    ]);
    press("Copy image");
    expect(calls.copyImage).toHaveBeenCalledWith("media://hero");
    press("Use in prompt");
    expect(calls.mention).toHaveBeenCalledWith("web", tab, ["/work/web/hero.png"], true);
    press("Move to Trash");
    expect(calls.trash).toHaveBeenCalledWith(picture);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("leaves out what a video without a prompt doesn't have", () => {
    show({ ...picture, kind: "video", prompt: "" }, null);
    expect(items()).toEqual(["Use in prompt", "Copy path", "Reveal in Finder", "Move to Trash"]);
  });

  it("says why a file can't go to an agent yet", () => {
    useTerminalTargets.setState({ byProject: {} });
    show();
    const use = [...document.querySelectorAll("button")].find((b) => b.textContent === "Use in prompt")!;
    expect(use.disabled).toBe(true);
    expect(use.title).toBe("Open a terminal in web to mention this file.");
  });

  it("offers to start an agent when none is open", () => {
    useTerminalTargets.setState({ byProject: {} });
    calls.starts = [{ id: "cli:claude", label: "Claude", agent: "claude" }];
    show();
    expect(items()[0]).toBe("Use in a new Claude tab");
  });
});
