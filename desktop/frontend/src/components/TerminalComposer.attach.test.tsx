// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const pick = vi.hoisted(() => vi.fn<() => Promise<string[]>>());
const upload = vi.hoisted(() => vi.fn<(id: string, path: string) => Promise<string>>());
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: () => {},
  EventsEmit: () => {},
  EventsOn: () => () => {},
  OnFileDrop: () => {},
  OnFileDropOff: () => {},
}));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  return { ...Object.fromEntries(names.map((name) => [name, async () => null])), PickFiles: pick };
});
vi.mock("../peer/uploadFiles", () => ({ uploadPeerFile: upload }));

import { mountComposer } from "./mountComposer";

let box: Awaited<ReturnType<typeof mountComposer>>;
afterEach(() => box.unmount());

const attach = () => act(async () => box.click(box.button("Attach files")));

describe("Attach files", () => {
  it("puts what was picked in the prompt as one step", async () => {
    pick.mockResolvedValue(["/pics/b.png", "/notes/a.txt"]);
    box = await mountComposer({}, { text: "match this" });
    await attach();
    expect(box.prompt()).toEqual({
      text: "match this [Image #1] [Image #2]",
      images: { 1: "/pics/b.png", 2: "/notes/a.txt" },
    });
    await box.undo();
    expect(box.prompt()).toEqual({ text: "match this", images: {} });
  });

  it("uploads to the computer the tab is on", async () => {
    pick.mockResolvedValue(["/notes/a.txt"]);
    upload.mockResolvedValue("/tmp/up/a.txt");
    box = await mountComposer({ terminalId: "peer-0a1b2c3d-t1" });
    await attach();
    expect(upload).toHaveBeenCalledWith("peer-0a1b2c3d-t1", "/notes/a.txt");
    await vi.waitFor(() => expect(box.prompt().images).toEqual({ 1: "/tmp/up/a.txt" }));
  });

  it("isn't offered in a shared tab", async () => {
    box = await mountComposer({ guest: true });
    expect(box.button("Attach files")).toBeNull();
    expect(box.button("New prompt")).not.toBeNull();
  });
});
