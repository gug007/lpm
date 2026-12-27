// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const transform = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<string>>());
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
    CheckAICLIs: async () => ({ claude: true }),
    TransformText: transform,
  };
});

import { mountComposer } from "./mountComposer";

let box: Awaited<ReturnType<typeof mountComposer>>;
afterEach(() => box.unmount());

const IMAGE = { 1: "/pics/a.png" };
const text = "Fix the table. maybe look at it too. See [Image #1] first";

function select(words: string): void {
  const walk = document.createTreeWalker(box.editor(), NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const at = node.textContent!.indexOf(words);
    if (at >= 0) window.getSelection()!.setBaseAndExtent(node, at, node, at + words.length);
  }
}
const openMenu = () => act(async () => box.click(box.button("AI actions")));
const pick = (label: string) =>
  act(async () => box.click([...document.querySelectorAll("button")].find((b) => b.textContent?.includes(label))!));

describe("Refine with words selected", () => {
  it("rewrites only those, and ⌘Z brings them back", async () => {
    transform.mockResolvedValue("Check that the example runs");
    box = await mountComposer({}, { text, images: IMAGE });
    select("maybe look at it too");
    await openMenu();
    expect(document.body.textContent).toContain("Only the 5 selected words");
    await pick("Improve prompt");
    expect(transform.mock.calls[0][7]).toBe("maybe look at it too");
    expect(box.prompt()).toEqual({
      text: "Fix the table. Check that the example runs. See [Image #1] first",
      images: IMAGE,
    });
    await box.undo();
    expect(box.prompt()).toEqual({ text, images: IMAGE });
  });

  it("works on the whole prompt with nothing selected", async () => {
    transform.mockResolvedValue("Better [Image #1]");
    box = await mountComposer({}, { text, images: IMAGE });
    await openMenu();
    expect(document.body.textContent).not.toContain("selected word");
    await pick("Improve prompt");
    expect(transform.mock.lastCall![7]).toBe(text);
    expect(box.prompt().text).toBe("Better [Image #1]");
  });
});
