// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  folders: {} as Record<string, { name: string; isDir: boolean }[]>,
}));

vi.mock("../../bridge/commands", () => ({
  ListDirEntries: vi.fn((root: string, rel: string) => {
    const dir = rel ? `${root.replace(/\/$/, "")}/${rel}` : root;
    return dir in mocks.folders
      ? Promise.resolve(mocks.folders[dir])
      : Promise.reject(new Error(`cannot open ${dir}`));
  }),
  NotesReadFileAsInput: vi.fn(() => Promise.resolve({ mimeType: "image/png", data: "iVBORw0KGgo=" })),
  ReadProjectFile: vi.fn(() => Promise.resolve({ content: "", binary: false, tooLarge: false, size: 0, writable: true })),
  GitShowPrefix: vi.fn(() => Promise.resolve("")),
  GitChangedFiles: vi.fn(() => Promise.resolve([])),
  GitFileDiff: vi.fn(() => Promise.resolve({ original: "", modified: "", binary: false, tooLarge: false })),
  GitDiff: vi.fn(() => Promise.resolve("")),
  GeneratedFileRecord: vi.fn(() => Promise.resolve(null)),
}));
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: vi.fn(),
  EventsOn: vi.fn(() => () => {}),
}));
vi.mock("./MonacoEditor", () => ({ MonacoEditor: () => null }));
vi.mock("./OpenFileWithDropdown", () => ({ OpenFileWithDropdown: () => null }));
vi.mock("./pdf/pdfEngine", () => ({ openPdf: vi.fn() }));
vi.mock("../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ projects: [] })) };
});

import * as commands from "../../bridge/commands";
import { openFileViewer, useFileViewerStore } from "../store/fileViewer";
import { FileViewerHost } from "./FileViewerHost";

const SHOTS = "/proj/shots";
const file = (name: string) => ({ name, isDir: false });

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.folders = {
    [SHOTS]: [file("10-done.png"), file("notes.md"), { name: "old", isDir: true }, file("2-list.png"), file("1-home.png")],
    "/proj/single": [file("only.png"), file("readme.md")],
    "/tmp/run": [file("a.png"), file("b.jpg")],
  };
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useFileViewerStore.getState().close();
  vi.clearAllMocks();
});

async function settle() {
  for (let i = 0; i < 4; i++) await act(async () => {});
}

async function view(absPath: string, projectRoot = "/proj") {
  await act(async () => root.render(<FileViewerHost />));
  await act(async () => openFileViewer({ absPath, line: 0, col: 0, projectRoot }));
  await settle();
}

const labelled = (label: string) => document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);
const shown = () => useFileViewerStore.getState().current?.absPath;
const headerText = () => document.querySelector("header")?.textContent ?? "";

async function click(label: string) {
  await act(async () => labelled(label)?.click());
  await settle();
}

async function press(key: string, init: KeyboardEventInit = {}) {
  await act(async () =>
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init })),
  );
  await settle();
}

describe("FileViewer image steps", () => {
  it("steps through the folder's images in the Files tab's order", async () => {
    await view(`${SHOTS}/2-list.png`);
    expect(headerText()).toContain("2 / 3");

    await click("Next image");
    expect(shown()).toBe(`${SHOTS}/10-done.png`);
    expect(headerText()).toContain("3 / 3");
    expect(labelled("Next image")?.disabled).toBe(true);

    await press("ArrowLeft");
    await press("ArrowLeft");
    expect(shown()).toBe(`${SHOTS}/1-home.png`);
    expect(labelled("Previous image")?.disabled).toBe(true);
    await press("ArrowLeft");
    expect(shown()).toBe(`${SHOTS}/1-home.png`);
  });

  it("lists the folder again on each step, so a new image joins", async () => {
    await view(`${SHOTS}/10-done.png`);
    expect(labelled("Next image")?.disabled).toBe(true);

    mocks.folders[SHOTS] = [...mocks.folders[SHOTS], file("11-after.png")];
    await press("ArrowLeft");
    await press("ArrowRight");
    expect(headerText()).toContain("3 / 4");
    expect(labelled("Next image")?.disabled).toBe(false);
  });

  it("leaves modified arrows to the app", async () => {
    await view(`${SHOTS}/2-list.png`);
    for (const init of [{ metaKey: true }, { altKey: true }, { shiftKey: true }]) {
      await press("ArrowRight", init);
    }
    expect(shown()).toBe(`${SHOTS}/2-list.png`);
  });

  it("steps once for a held arrow", async () => {
    await view(`${SHOTS}/1-home.png`);
    await press("ArrowRight");
    await press("ArrowRight", { repeat: true });
    await press("ArrowRight", { repeat: true });
    expect(shown()).toBe(`${SHOTS}/2-list.png`);
  });

  it("stays minimized while stepping, and leaves the arrow keys to the app there", async () => {
    await view(`${SHOTS}/2-list.png`);
    await act(async () => labelled("Minimize")?.click());

    await press("ArrowRight");
    expect(shown()).toBe(`${SHOTS}/2-list.png`);

    await click("Next image");
    expect(shown()).toBe(`${SHOTS}/10-done.png`);
    expect(useFileViewerStore.getState().mode).toBe("minimized");
  });

  it("offers no steps for an image alone in its folder", async () => {
    await view("/proj/single/only.png");
    expect(labelled("Next image")).toBeNull();
    expect(headerText()).not.toContain("1 / 1");
  });

  it("offers no steps for a file that isn't an image", async () => {
    await view(`${SHOTS}/notes.md`);
    expect(commands.ListDirEntries).not.toHaveBeenCalled();
    expect(labelled("Next image")).toBeNull();
  });

  it("lists an image outside the project through its own folder", async () => {
    await view("/tmp/run/b.jpg");
    expect(commands.ListDirEntries).toHaveBeenCalledWith("/tmp/run", "");
    await click("Previous image");
    expect(shown()).toBe("/tmp/run/a.png");
  });

  it("reads ahead the way you step, never the image just left", async () => {
    await view(`${SHOTS}/1-home.png`);
    await act(async () => new Promise((r) => setTimeout(r, 350)));
    const reads = (name: string) =>
      vi.mocked(commands.NotesReadFileAsInput).mock.calls.filter(([p]) => p === `${SHOTS}/${name}`).length;
    expect(reads("2-list.png")).toBe(1);

    await click("Next image");
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(shown()).toBe(`${SHOTS}/2-list.png`);
    expect(reads("2-list.png")).toBe(1);
    expect(reads("1-home.png")).toBe(1);
    expect(reads("10-done.png")).toBe(1);
  });
});
