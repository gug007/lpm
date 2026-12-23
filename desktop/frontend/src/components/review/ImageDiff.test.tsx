// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GitImageVersion } from "../../../bridge/commands";
import type { ImageVersion } from "./changedImage";
import { ImageDiff } from "./ImageDiff";
import { useImageDiffWay } from "./imageDiffWay";

vi.mock("../../../bridge/commands", () => ({ GitImageVersion: vi.fn() }));

let gitChanged: ((files: string[] | null) => void) | null = null;
vi.mock("../../hooks/useGitChanged", () => ({
  useGitChanged: (_: string, onChanged: (files: string[] | null) => void) => {
    gitChanged = onChanged;
  },
}));

const read = vi.mocked(GitImageVersion);
const review = { root: "/p/app", mode: "working" as const, base: "" };
const picture = (data: string, size = 2048): ImageVersion => ({ state: "shown", size, mimeType: "image/png", data });

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  read.mockReset();
  useImageDiffWay.setState({ way: "sides" });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const answer = (old: ImageVersion, now: ImageVersion) =>
  read.mockImplementation(async (_cwd, _file, side) => (side === "old" ? old : now));

const show = async (props: { path?: string; status?: string; oldPath?: string } = {}) => {
  await act(async () => root.render(<ImageDiff review={review} path="logo.png" status="modified" {...props} />));
  await act(async () => vi.advanceTimersByTimeAsync(100));
};

const pictures = () => [...container.querySelectorAll("img")];
const alts = () => pictures().map((img) => img.alt);
const press = (label: string) =>
  act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent === label)!.click());

function load(img: HTMLImageElement, width: number, height: number) {
  Object.defineProperty(img, "naturalWidth", { value: width, configurable: true });
  Object.defineProperty(img, "naturalHeight", { value: height, configurable: true });
  return act(async () => void img.dispatchEvent(new Event("load")));
}

describe("ImageDiff", () => {
  it("shows both pictures with what they are and how big", async () => {
    answer(picture("AAAA"), picture("BBBB", 4096));
    await show();
    expect(alts()).toEqual(["Before", "After"]);
    expect(pictures()[1].src).toBe("data:image/png;base64,BBBB");
    await load(pictures()[1], 512, 256);
    expect(container.textContent).toContain("After512 × 256 · 4 KB");
  });

  it("reads nothing for a row that only passed by", async () => {
    answer(picture("AAAA"), picture("BBBB"));
    await act(async () => root.render(<ImageDiff review={review} path="logo.png" status="modified" />));
    act(() => root.render(null));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(read).not.toHaveBeenCalled();
  });

  it("shows the one picture an added or a deleted file has", async () => {
    answer(picture("AAAA"), picture("BBBB"));
    await show({ status: "added" });
    expect(alts()).toEqual(["Added"]);
    await show({ status: "deleted" });
    expect(alts()).toEqual(["Deleted"]);
    expect(container.querySelectorAll("button")).toHaveLength(0);
  });

  it("lays one over the other to swipe or fade, and remembers which", async () => {
    answer(picture("AAAA"), picture("BBBB"));
    await show();
    await press("Swipe");
    const slider = container.querySelector<HTMLInputElement>('input[type="range"]')!;
    expect(slider.value).toBe("50");
    expect(pictures()[0].parentElement!.style.clipPath).toBe("inset(0 50% 0 0)");
    await press("Fade");
    expect(pictures()[0].parentElement!.style.opacity).toBe("0.5");
    expect(useImageDiffWay.getState().way).toBe("fade");
  });

  it("shows a picture that only moved once", async () => {
    answer(picture("AAAA"), picture("AAAA"));
    await show({ path: "brand/logo.png", status: "renamed", oldPath: "mark.png" });
    expect(alts()).toEqual(["Same picture (was mark.png)"]);
  });

  it("says why a side can't be shown, and still shows the other", async () => {
    answer({ state: "tooLarge", size: 30 * 1024 * 1024 }, picture("BBBB"));
    await show();
    expect(container.textContent).toContain("Too large to show (30 MB)");
    expect(alts()).toEqual(["After"]);
    answer({ state: "notDownloaded" }, picture("BBBB"));
    await show({ path: "other.png" });
    expect(container.textContent).toContain("Kept in Git LFS");
  });

  it("goes back to side by side when one of the two can't be drawn", async () => {
    answer(picture("AAAA"), picture("BBBB"));
    await show();
    await press("Swipe");
    await act(async () => void pictures()[0].dispatchEvent(new Event("error")));
    expect(container.querySelector('input[type="range"]')).toBeNull();
    await act(async () => void pictures()[0].dispatchEvent(new Event("error")));
    expect(container.textContent).toContain("This picture can't be shown here");
  });

  it("reads again when git says this file changed, and not for another", async () => {
    answer(picture("AAAA"), picture("BBBB"));
    await show();
    answer(picture("AAAA"), picture("CCCC"));
    await act(async () => gitChanged!(["src/app.ts"]));
    expect(pictures()[1].src).toContain("BBBB");
    await act(async () => gitChanged!(["logo.png"]));
    expect(pictures()[1].src).toContain("CCCC");
  });
});
