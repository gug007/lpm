// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({ files: new Set<string>(), drawable: new Set<string>() }));
const warned = vi.hoisted(() => vi.fn());
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: () => {},
  EventsEmit: () => {},
  EventsOn: () => () => {},
  OnFileDrop: () => {},
  OnFileDropOff: () => {},
}));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  return {
    ...Object.fromEntries(names.map((name) => [name, async () => null])),
    FileExists: async (path: string) => {
      if (path.startsWith("/offline/")) throw new Error("not connected");
      return disk.files.has(path);
    },
    NotesReadFileAsInput: async (path: string) => {
      if (!disk.drawable.has(path)) throw new Error("cannot read");
      return { mimeType: "image/png", data: "eA==" };
    },
  };
});
vi.mock("../notifications/toast", () => ({
  toast: { warning: warned, dismiss: vi.fn(), error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

import { mountComposer } from "./mountComposer";

const GONE = "/tmp/clipboard-1.png";
const KEPT = "/pics/kept.png";
let box: Awaited<ReturnType<typeof mountComposer>>;

const chips = () => [...box.host.querySelectorAll<HTMLElement>("[data-img]")];
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));

beforeEach(async () => {
  warned.mockReset();
  disk.files = new Set([KEPT]);
  disk.drawable = new Set([KEPT]);
});
afterEach(() => box.unmount());

describe("a picture that is no longer on disk", () => {
  beforeEach(async () => {
    box = await mountComposer({}, { text: "Fix [Image #1] like [Image #2]", images: { 1: GONE, 2: KEPT } });
    await settle();
  });

  it("is said on its chip", () => {
    expect(chips().map((chip) => chip.textContent)).toEqual(["Image 1 is gone", "Image 2"]);
    expect(chips().map((chip) => "gone" in chip.dataset)).toEqual([true, false]);
  });

  it("stops Send, which can go without it", async () => {
    await box.press("Enter");
    expect(box.sent).toEqual([]);
    expect(warned.mock.calls[0][0]).toBe("Image 1 is gone");
    expect(box.prompt().text).toBe("Fix [Image #1] like [Image #2]");

    const { action } = warned.mock.calls[0][1];
    expect(action.label).toBe("Send without it");
    await act(async () => action.onClick());
    await vi.waitFor(() => expect(box.sent).toHaveLength(1));
    expect(JSON.stringify(box.sent[0])).not.toContain(GONE);
    expect(JSON.stringify(box.sent[0])).toContain(KEPT);
  });

  it("stops Send once", async () => {
    await box.press("Enter");
    await box.press("Enter");
    await vi.waitFor(() => expect(box.sent).toHaveLength(1));
    expect(warned).toHaveBeenCalledTimes(1);
  });
});

it("keeps the usual chip for a picture that is there but can't be drawn", async () => {
  disk.files.add("/pics/odd.png");
  box = await mountComposer({}, { text: "[Image #1]", images: { 1: "/pics/odd.png" } });
  await settle();
  expect(chips()[0].textContent).toBe("Image 1");
  await box.press("Enter");
  await vi.waitFor(() => expect(box.sent).toHaveLength(1));
});

it("doesn't call a picture gone when its computer can't be asked", async () => {
  box = await mountComposer({}, { text: "[Image #1]", images: { 1: "/offline/a.png" } });
  await settle();
  expect(chips()[0].textContent).toBe("Image 1");
});
