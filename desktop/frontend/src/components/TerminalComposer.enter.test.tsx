// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const system = vi.hoisted(() => ({ isMac: true }));
vi.mock("../platform", async (original) => ({
  ...(await original<typeof import("../platform")>()),
  get isMac() {
    return system.isMac;
  },
}));
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: () => {},
  EventsEmit: () => {},
  EventsOn: () => () => {},
  OnFileDrop: () => {},
  OnFileDropOff: () => {},
}));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  return Object.fromEntries(names.map((name) => [name, async () => null]));
});

import { mountComposer } from "./mountComposer";

let box: Awaited<ReturnType<typeof mountComposer>>;
let sent: { input: string | string[]; now?: boolean }[];

const press = (mods: KeyboardEventInit) => box.press("Enter", mods);

beforeEach(async () => {
  system.isMac = true;
  sent = [];
  box = await mountComposer({ onSubmit: (input, now) => sent.push({ input, now }) > 0 }, { text: "Fix the cart" });
});

afterEach(() => box.unmount());

describe("Enter in the prompt box", () => {
  it("sends, for Claude to take after its turn", async () => {
    await press({});
    await vi.waitFor(() => expect(sent).toEqual([{ input: "Fix the cart", now: false }]));
  });

  it("with Control on a Mac sends for Claude to take now", async () => {
    await press({ ctrlKey: true });
    await vi.waitFor(() => expect(sent).toEqual([{ input: "Fix the cart", now: true }]));
  });

  it("with ⌘ on a Mac saves a draft", async () => {
    await press({ metaKey: true });
    await vi.waitFor(() => expect(box.editor().textContent).toBe(""));
    expect(sent).toEqual([]);
  });

  it("with Ctrl elsewhere saves a draft", async () => {
    system.isMac = false;
    await press({ ctrlKey: true });
    await vi.waitFor(() => expect(box.editor().textContent).toBe(""));
    expect(sent).toEqual([]);
  });
});
